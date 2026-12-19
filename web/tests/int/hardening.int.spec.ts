import ExcelJS from 'exceljs'
import { commitTransaction, createLocalReq, getPayload, initTransaction, type Payload, type PayloadRequest } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import { checkoutEndpoint } from '@/endpoints/checkout'
import { productImportEndpoint } from '@/endpoints/excel'
import { orderLookupEndpoint } from '@/endpoints/orderLookup'
import { EXCEL_COLUMNS } from '@/lib/excel/rowToProduct'
import { notifyNewOrder } from '@/lib/notify/notifyNewOrder'
import { stampExport } from '../helpers/excel'

const scheduled: (() => unknown)[] = []
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: (task: () => unknown) => {
    scheduled.push(task)
  },
}))

let payload: Payload
let user: { id: number | string; collection: string }
const run = Date.now().toString(36)
let seq = 0
const ip = () => `${100 + Math.floor(Math.random() * 100)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`
const phone = () => `08${String(Date.now() % 1e5).padStart(5, '0')}${String(seq++ % 1000).padStart(3, '0')}`
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function call(endpoint: { handler: (req: never) => Promise<Response> | Response }, opts: { body?: unknown; query?: Record<string, string>; method?: string } = {}) {
  const req = await createLocalReq({}, payload)
  Object.assign(req, {
    method: opts.method ?? 'POST',
    headers: new Headers({ 'x-forwarded-for': ip() }),
    json: async () => opts.body,
    searchParams: new URLSearchParams(opts.query ?? {}),
    query: opts.query ?? {},
  })
  const res = await endpoint.handler(req as never)
  return { status: res.status, body: (await res.json()) as Record<string, any> } // eslint-disable-line @typescript-eslint/no-explicit-any
}

const product = (stockQty: number) =>
  payload.create({
    collection: 'products',
    data: { name: `HD ${run}-${seq++}`, sku: `HD-${run}-${seq++}`, price: 100000, status: 'published', stockQty } as never,
    overrideAccess: true,
    context: { skipRevalidate: true },
  })

const newOrder = (productId: number | string, qty: number) =>
  payload.create({
    collection: 'orders',
    data: { source: 'store', customerName: 'Khách', payment: 'cod', lines: [{ product: productId, nameSnapshot: 'x', unitPrice: 100000, qty }] } as never,
    overrideAccess: true,
  })

const productOf = (id: number | string) => payload.findByID({ collection: 'products', id, overrideAccess: true, depth: 0 })
const orderOf = (id: number | string) => payload.findByID({ collection: 'orders', id, overrideAccess: true, depth: 0 })
const confirm = (id: number | string) => payload.update({ collection: 'orders', id, data: { status: 'confirmed' }, overrideAccess: true })

async function importRows(rows: { sku: string; stock: number; atExport: number }[]) {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('S')
  ws.addRow([...EXCEL_COLUMNS])
  for (const r of rows) ws.addRow([r.sku, null, null, null, null, null, r.stock, r.atExport, null, null, null])
  stampExport(wb)
  const fd = new FormData()
  fd.set('file', new File([(await wb.xlsx.writeBuffer()) as ArrayBuffer], 'x.xlsx'))
  const req = { payload, context: {}, user, formData: async () => fd } as unknown as PayloadRequest
  const res = await productImportEndpoint.handler(req)
  return (await res.json()) as { updated: number; errors: { row: number; message: string }[] }
}

describe('stock and money hardening', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    const u = await payload.create({ collection: 'users', data: { email: `hd-${run}@test.local`, password: 'Passw0rd!x', name: 'HD' } })
    user = { id: u.id, collection: 'users' }
    await payload.updateGlobal({ slug: 'site-settings', data: { bank: { bankId: 'VCB', accountNo: '123', accountName: 'CUA HANG' } }, overrideAccess: true })
  })
  beforeEach(() => {
    scheduled.length = 0
    process.env.ZALO_BOT_TOKEN = 'test-token'
    process.env.ZALO_BOT_CHAT_ID = '1'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }))))
  })
  afterAll(() => {
    vi.unstubAllGlobals()
    delete process.env.ZALO_BOT_TOKEN
    delete process.env.ZALO_BOT_CHAT_ID
  })

  it('excel import rejects every row of a SKU that appears twice instead of applying its delta twice', async () => {
    const p = await product(10)
    const body = await importRows([
      { sku: p.sku, stock: 15, atExport: 10 },
      { sku: p.sku, stock: 15, atExport: 10 },
    ])
    expect((await productOf(p.id)).stockQty).toBe(10)
    expect(body.updated).toBe(0)
    expect(body.errors.map((e) => e.row)).toEqual([2, 3])
    expect(body.errors[0].message).toContain('trùng')
  })

  it('public REST and GraphQL reads never expose stockQty, soldCount, avgCost or stockValue', async () => {
    const p = await product(7)
    for (const api of ['REST', 'GraphQL'] as const) {
      const req = await createLocalReq({}, payload)
      req.payloadAPI = api
      const doc = (await payload.find({ collection: 'products', where: { id: { equals: p.id } }, overrideAccess: false, req })).docs[0]
      expect(doc?.name).toBe(p.name)
      expect(doc).not.toHaveProperty('stockQty')
      expect(doc).not.toHaveProperty('soldCount')
      expect(doc).not.toHaveProperty('avgCost')
      expect(doc).not.toHaveProperty('stockValue')
      for (const field of ['stockQty', 'soldCount', 'avgCost', 'stockValue']) {
        const probe = payload.find({ collection: 'products', where: { and: [{ id: { equals: p.id } }, { [field]: { greater_than: 5 } }] }, overrideAccess: false, req })
        await expect(probe, `${api} filter on ${field}`).rejects.toThrow()
      }
    }
    const local = (await payload.find({ collection: 'products', where: { id: { equals: p.id }, stockQty: { greater_than: 5 } }, overrideAccess: false })).docs[0]
    expect(local?.stockQty).toBe(7)
  })

  it('concurrent confirms of different orders for the same product deduct every unit', async () => {
    const p = await product(50)
    const orders = await Promise.all(Array.from({ length: 8 }, () => newOrder(p.id, 1)))
    await Promise.all(orders.map((o) => confirm(o.id)))
    const after = await productOf(p.id)
    expect(after.stockQty).toBe(42)
    expect(after.soldCount).toBe(8)
  })

  it('an excel stock edit made while an order confirm is in flight keeps both changes', async () => {
    const p = await product(20)
    const o = await newOrder(p.id, 2)
    const staff = await createLocalReq({}, payload)
    await initTransaction(staff)
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'confirmed' }, req: staff, overrideAccess: true })
    const importing = importRows([{ sku: p.sku, stock: 25, atExport: 20 }])
    await sleep(1000)
    await commitTransaction(staff)
    expect((await importing).errors).toEqual([])
    expect((await productOf(p.id)).stockQty).toBe(23)
  })

  it('a staff price edit made while an order confirm is in flight does not put the sold units back', async () => {
    const p = await product(20)
    const o = await newOrder(p.id, 2)
    const staff = await createLocalReq({}, payload)
    await initTransaction(staff)
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'confirmed' }, req: staff, overrideAccess: true })
    const editing = payload.update({ collection: 'products', id: p.id, data: { price: 90000 }, overrideAccess: true, context: { skipRevalidate: true } })
    await sleep(1000)
    await commitTransaction(staff)
    await editing
    const after = await productOf(p.id)
    expect(after.price).toBe(90000)
    expect(after.stockQty).toBe(18)
    expect(after.soldCount).toBe(2)
  })

  it('editing the lines of a confirmed order moves stock by the difference', async () => {
    const [a, b] = await Promise.all([product(10), product(10)])
    const o = await newOrder(a.id, 1)
    await confirm(o.id)
    const line = (id: number, qty: number) => ({ product: id, nameSnapshot: 'x', unitPrice: 100000, qty })
    await payload.update({ collection: 'orders', id: o.id, data: { lines: [line(a.id, 3)] }, overrideAccess: true })
    expect((await productOf(a.id)).stockQty).toBe(7)
    expect((await productOf(a.id)).soldCount).toBe(3)
    await payload.update({ collection: 'orders', id: o.id, data: { lines: [line(b.id, 2)] }, overrideAccess: true })
    expect((await productOf(a.id)).stockQty).toBe(10)
    expect((await productOf(b.id)).stockQty).toBe(8)
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'cancelled' }, overrideAccess: true })
    expect((await productOf(b.id)).stockQty).toBe(10)
  })

  it('two staff editing the lines of one confirmed order at once leave stock matching the saved lines', async () => {
    const p = await product(20)
    const o = await newOrder(p.id, 1)
    await confirm(o.id)
    const edit = (qty: number) =>
      payload.update({ collection: 'orders', id: o.id, data: { lines: [{ product: p.id, nameSnapshot: 'x', unitPrice: 100000, qty }] }, overrideAccess: true })
    await Promise.all([edit(4), edit(6)])
    const saved = (await orderOf(o.id)).lines[0].qty
    expect((await productOf(p.id)).stockQty).toBe(20 - saved)
  })

  it('a bulk product edit made while an order confirm is in flight keeps the sale and the ledger equal to the stock', async () => {
    const p = await product(20)
    const o = await newOrder(p.id, 2)
    const staff = await createLocalReq({}, payload)
    await initTransaction(staff)
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'confirmed' }, req: staff, overrideAccess: true })
    const bulk = payload.update({ collection: 'products', where: { id: { equals: p.id } }, data: { price: 95000 }, overrideAccess: true, context: { skipRevalidate: true } })
    await sleep(1000)
    await commitTransaction(staff)
    expect((await bulk).errors).toEqual([])
    const after = await productOf(p.id)
    expect(after.price).toBe(95000)
    expect(after.stockQty).toBe(18)
    const ledger = await payload.find({ collection: 'stock-movements', where: { product: { equals: p.id } }, overrideAccess: true, pagination: false })
    expect(ledger.docs.reduce((sum, m) => sum + m.qtyChange, 0)).toBe(18)
  })

  it('deleting an order while it is being confirmed is refused and the sale stays', async () => {
    const p = await product(20)
    const o = await newOrder(p.id, 2)
    const staff = await createLocalReq({}, payload)
    await initTransaction(staff)
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'confirmed' }, req: staff, overrideAccess: true })
    const deleting = payload.delete({ collection: 'orders', id: o.id, overrideAccess: true }).then(
      () => 'deleted',
      (e: Error) => e.message,
    )
    await sleep(1000)
    await commitTransaction(staff)
    expect(await deleting).toContain('Không thể xóa đơn đã chốt')
    expect((await orderOf(o.id)).status).toBe('confirmed')
    expect((await productOf(p.id)).stockQty).toBe(18)
  })

  it('an order edit that asks for only some fields back does not move stock', async () => {
    const p = await product(10)
    const o = await newOrder(p.id, 3)
    await confirm(o.id)
    await payload.update({ collection: 'orders', id: o.id, data: { note: 'gọi trước khi giao' }, select: { note: true }, overrideAccess: true })
    expect((await productOf(p.id)).stockQty).toBe(7)
  })

  it('recording the notify result never writes back a stale order status', async () => {
    const p = await product(5)
    const o = await newOrder(p.id, 1)
    const staff = await createLocalReq({}, payload)
    await initTransaction(staff)
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'confirmed' }, req: staff, overrideAccess: true })
    const notifying = notifyNewOrder(
      { id: o.id, code: o.code, total: o.total ?? 0, payment: 'cod', customerName: 'Khách', phone: '0912345678', lines: [{ nameSnapshot: 'x', qty: 1, unitPrice: 100000 }] },
      {},
      payload,
    )
    await sleep(1000)
    await commitTransaction(staff)
    expect(await notifying).toBe('zalo_ok')
    const final = await orderOf(o.id)
    expect(final.status).toBe('confirmed')
    expect(final.notifyStatus).toBe('zalo_ok')
    expect((await productOf(p.id)).stockQty).toBe(4)
  })

  it('checkout answers before notifying the shop, and the scheduled notify records its result', async () => {
    const p = await product(5)
    const r = await call(checkoutEndpoint, {
      body: { idempotencyKey: crypto.randomUUID(), customerName: 'Khách', phone: phone(), payment: 'cod', lines: [{ productId: String(p.id), qty: 1 }] },
    })
    expect(r.status).toBe(201)
    expect(fetch).not.toHaveBeenCalled()
    expect(scheduled).toHaveLength(1)
    const o = (await payload.find({ collection: 'orders', where: { code: { equals: r.body.code } }, overrideAccess: true })).docs[0]
    expect(o.notifyStatus).toBe('pending')
    await scheduled[0]()
    expect((await orderOf(o.id)).notifyStatus).toBe('zalo_ok')
  })

  it('no payment QR for cancelled or completed orders, on lookup or on a replayed checkout', async () => {
    const p = await product(5)
    const ph = phone()
    const body = { idempotencyKey: crypto.randomUUID(), customerName: 'Khách', phone: ph, payment: 'bank_transfer', lines: [{ productId: String(p.id), qty: 1 }] }
    const created = await call(checkoutEndpoint, { body })
    expect(created.body.vietqrUrl).toContain('img.vietqr.io')
    const lookup = () => call(orderLookupEndpoint, { method: 'GET', query: { phone: ph, code: created.body.code } })
    expect((await lookup()).body.vietqrUrl).toContain('img.vietqr.io')

    const o = (await payload.find({ collection: 'orders', where: { code: { equals: created.body.code } }, overrideAccess: true })).docs[0]
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'cancelled' }, overrideAccess: true })
    expect((await lookup()).body.status).toBe('cancelled')
    expect((await lookup()).body.vietqrUrl).toBeUndefined()
    expect((await call(checkoutEndpoint, { body })).body.vietqrUrl).toBeUndefined()

    const ph2 = phone()
    const done = await call(checkoutEndpoint, { body: { ...body, idempotencyKey: crypto.randomUUID(), phone: ph2 } })
    const o2 = (await payload.find({ collection: 'orders', where: { code: { equals: done.body.code } }, overrideAccess: true })).docs[0]
    for (const status of ['confirmed', 'shipping', 'completed'] as const) {
      await payload.update({ collection: 'orders', id: o2.id, data: { status, ...(status === 'shipping' ? { trackingCode: 'VD1' } : {}) }, overrideAccess: true })
    }
    const l2 = await call(orderLookupEndpoint, { method: 'GET', query: { phone: ph2, code: done.body.code } })
    expect(l2.body.status).toBe('completed')
    expect(l2.body.vietqrUrl).toBeUndefined()
  })
})
