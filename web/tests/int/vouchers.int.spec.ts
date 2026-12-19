import { getPayload, type Endpoint, type Payload, type PayloadRequest } from 'payload'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import { voucherCancelEndpoint, voucherCopyEndpoint, voucherPostEndpoint } from '@/endpoints/vouchers'
import { COMPLETED_LINES_LOCKED, PERIOD_LINES_LOCKED } from '@/hooks/orderStock'
import { POSTED_LOCKED } from '@/hooks/voucherGuards'
import type { StockMovement } from '@/payload-types'
import { dayOnly, newProduct, postPurchase, vnDayAgo, type StaffUser } from '../helpers/inventory'

let payload: Payload
let user: StaffUser
let supplier: number
const run = Date.now().toString(36)

const reqOf = (extra: Record<string, unknown>) => ({ payload, context: { skipRevalidate: true }, ...extra }) as unknown as PayloadRequest

async function call(endpoint: Endpoint, id: number, body?: unknown, who: StaffUser | null = user) {
  const res = await endpoint.handler(reqOf({ user: who, routeParams: { id: String(id) }, json: async () => body }))
  return { status: res.status, body: await res.json() }
}
const post = (id: number) => call(voucherPostEndpoint, id)
const cancel = (id: number, reason?: string) => call(voucherCancelEndpoint, id, reason === undefined ? {} : { reason })
const copy = (id: number) => call(voucherCopyEndpoint, id)

// Every product a test makes is checked against its ledger once the test is over.
let touched: number[] = []
async function product() {
  const p = await newProduct(payload)
  touched.push(p.id)
  return p
}
const productOf = (id: number) => payload.findByID({ collection: 'products', id, overrideAccess: true, depth: 0 })
const voucherOf = (id: number) => payload.findByID({ collection: 'inventory-vouchers', id, overrideAccess: true, depth: 0 })

/** A draft made by staff. `docDate` is a Vietnam day `YYYY-MM-DD`, default today. */
const draft = (data: Record<string, unknown> & { docDate?: string }) =>
  payload.create({ collection: 'inventory-vouchers', data: { ...data, docDate: dayOnly(data.docDate ?? vnDayAgo(0)) } as never, user, overrideAccess: false })

const newOrder = (productId: number, qty: number) =>
  payload.create({
    collection: 'orders',
    data: { source: 'store', customerName: 'Khách', payment: 'cod', lines: [{ product: productId, nameSnapshot: 'x', unitPrice: 300000, qty }] } as never,
    overrideAccess: true,
  })
const setStatus = (id: number, status: 'confirmed' | 'shipping' | 'completed' | 'cancelled') =>
  payload.update({ collection: 'orders', id, data: { status }, overrideAccess: true })

/** The product's ledger in chain order: (occurredAt, id). */
async function ledger(productId: number): Promise<StockMovement[]> {
  const docs = (await payload.find({ collection: 'stock-movements', where: { product: { equals: productId } }, pagination: false, depth: 0, overrideAccess: true })).docs
  return docs.sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt) || a.id - b.id)
}
const active = async (productId: number) => (await ledger(productId)).filter((m) => !m.cancelled)
const thisMonth = () => vnDayAgo(0).slice(2, 4) + vnDayAgo(0).slice(5, 7)
const seqOf = (code: string) => Number(code.slice(-4))

describe('inventory vouchers: post, cancel, copy', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    const u = await payload.create({ collection: 'users', data: { email: `pk-${run}@test.local`, password: 'Passw0rd!x', name: 'PK' } })
    user = { id: u.id, collection: 'users' }
    supplier = (await payload.create({ collection: 'suppliers', data: { name: `NCC ${run}` }, overrideAccess: true })).id
  })
  afterEach(async () => {
    const ids = touched
    touched = []
    for (const id of ids) {
      const p = await productOf(id)
      const rows = await active(id)
      expect(rows.reduce((s, m) => s + m.qtyChange, 0), `Σ qtyChange of product ${id}`).toBe(p.stockQty)
      expect(rows.at(-1)?.valueAfter ?? 0, `last valueAfter of product ${id}`).toBe(p.stockValue)
    }
  })
  afterAll(async () => {
    await payload.updateGlobal({ slug: 'site-settings', data: { lockedThrough: null }, overrideAccess: true })
  })

  it('refuses anonymous callers', async () => {
    const p = await product()
    const v = await draft({ type: 'stocktake', lines: [{ product: p.id, qty: 1 }] })
    expect((await call(voucherPostEndpoint, v.id, undefined, null)).status).toBe(401)
    expect((await call(voucherCancelEndpoint, v.id, { reason: 'x' }, null)).status).toBe(401)
    expect((await call(voucherCopyEndpoint, v.id, undefined, null)).status).toBe(401)
    expect((await voucherOf(v.id)).status).toBe('draft')
  })

  it('posting a purchase writes one ledger row, numbers the voucher by month and keeps its totals', async () => {
    const p = await product()
    const v = await draft({ type: 'purchase', supplier, lines: [{ product: p.id, qty: 10, unitCost: 100000, vatRate: 10 }] })
    const res = await post(v.id)
    expect(res.status).toBe(200)
    expect(res.body.code).toMatch(/^NM-\d{4}-\d{4}$/)
    expect(res.body.code.slice(3, 7)).toBe(thisMonth())
    // NM unit cost is ex-VAT: the 10% VAT is not stock value.
    expect(await productOf(p.id)).toMatchObject({ stockQty: 10, stockValue: 1000000, avgCost: 100000 })
    const rows = await ledger(p.id)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ reason: 'purchase', voucher: v.id, qtyChange: 10, unitCost: 100000, valueChange: 1000000, user: user.id })
    expect(await voucherOf(v.id)).toMatchObject({ status: 'posted', code: res.body.code, postedBy: user.id, amount: 1000000, vatAmount: 100000, total: 1100000 })
    expect((await voucherOf(v.id)).postedAt).toBeTruthy()
  })

  it('codes count up per type and month, also when posted at the same time', async () => {
    const p = await product()
    const q = await product()
    const nm = await Promise.all([1, 2, 3].map(() => draft({ type: 'purchase', supplier, lines: [{ product: p.id, qty: 1, unitCost: 1000 }] })))
    const codes = (await Promise.all(nm.map((v) => post(v.id)))).map((r) => r.body.code as string)
    const seqs = codes.map(seqOf).sort((a, b) => a - b)
    expect(seqs[1]).toBe(seqs[0] + 1)
    expect(seqs[2]).toBe(seqs[0] + 2)
    const xh = await draft({ type: 'write_off', reason: 'Vỡ', lines: [{ product: p.id, qty: 1 }] })
    expect((await post(xh.id)).body.code).toMatch(new RegExp(`^XH-${thisMonth()}-\\d{4}$`))
    const old = await draft({ type: 'stocktake', docDate: '2026-11-30', lines: [{ product: q.id, qty: 0 }] })
    expect((await post(old.id)).body.code).toMatch(/^KK-2611-\d{4}$/)
  })

  it('posting twice is refused, and two posts racing on one draft write it once', async () => {
    const p = await product()
    const v = await draft({ type: 'purchase', supplier, lines: [{ product: p.id, qty: 2, unitCost: 50000 }] })
    expect((await post(v.id)).status).toBe(200)
    expect(await post(v.id)).toEqual({ status: 409, body: { error: 'Phiếu đã ghi sổ' } })

    const w = await draft({ type: 'purchase', supplier, lines: [{ product: p.id, qty: 3, unitCost: 50000 }] })
    const both = await Promise.all([post(w.id), post(w.id)])
    expect(both.map((r) => r.status).sort()).toEqual([200, 409])
    expect(both.find((r) => r.status === 409)?.body).toEqual({ error: 'Phiếu đã ghi sổ' })
    expect((await ledger(p.id)).filter((m) => m.voucher === w.id)).toHaveLength(1)
    expect(await productOf(p.id)).toMatchObject({ stockQty: 5, stockValue: 250000 })
  })

  it('a posted voucher cannot be edited or deleted; a draft can be deleted', async () => {
    const p = await product()
    const v = await postPurchase(payload, user, [{ product: p.id, qty: 4, unitCost: 10000 }])
    await expect(
      payload.update({ collection: 'inventory-vouchers', id: v.id, data: { lines: [{ product: p.id, qty: 40, unitCost: 10000 }] }, user }),
    ).rejects.toMatchObject({ data: { errors: [{ message: POSTED_LOCKED }] } })
    await expect(
      payload.update({ collection: 'inventory-vouchers', id: v.id, data: { lines: [{ product: p.id, qty: 40, unitCost: 10000 }] }, user, overrideAccess: false }),
    ).rejects.toThrow()
    await expect(payload.delete({ collection: 'inventory-vouchers', id: v.id, user })).rejects.toThrow(/không xóa được/)
    expect((await voucherOf(v.id)).lines).toMatchObject([{ product: p.id, qty: 4 }])

    const d = await draft({ type: 'stocktake', lines: [{ product: p.id, qty: 1 }] })
    await payload.delete({ collection: 'inventory-vouchers', id: d.id, user, overrideAccess: false })
    expect((await payload.count({ collection: 'inventory-vouchers', where: { id: { equals: d.id } }, overrideAccess: true })).totalDocs).toBe(0)
  })

  it('cancelling needs a reason, keeps the rows, adds reversals and puts stock back', async () => {
    const p = await product()
    await postPurchase(payload, user, [{ product: p.id, qty: 5, unitCost: 80000 }])
    const v = await postPurchase(payload, user, [{ product: p.id, qty: 10, unitCost: 100000 }])
    expect(await productOf(p.id)).toMatchObject({ stockQty: 15, stockValue: 1400000 })
    const [orig] = (await ledger(p.id)).filter((m) => m.voucher === v.id)

    expect(await cancel(v.id)).toEqual({ status: 400, body: { error: 'Cần lý do hủy phiếu' } })
    expect(await cancel(v.id, '   ')).toEqual({ status: 400, body: { error: 'Cần lý do hủy phiếu' } })
    expect(await cancel(v.id, 'Nhập nhầm giá')).toEqual({ status: 200, body: { ok: true } })

    const rows = (await ledger(p.id)).filter((m) => m.voucher === v.id)
    expect(rows).toHaveLength(2)
    expect(rows.find((m) => m.id === orig.id)).toMatchObject({ qtyChange: 10, valueChange: 1000000, cancelled: true })
    expect(rows.find((m) => m.reverses === orig.id)).toMatchObject({ reason: 'purchase', qtyChange: -10, valueChange: -1000000, cancelled: true })
    expect(await productOf(p.id)).toMatchObject({ stockQty: 5, stockValue: 400000, avgCost: 80000 })
    const saved = await voucherOf(v.id)
    expect(saved).toMatchObject({ status: 'cancelled', cancelReason: 'Nhập nhầm giá', cancelledBy: user.id, code: v.code })
    expect(saved.cancelledAt).toBeTruthy()

    expect((await cancel(v.id, 'Lần nữa')).status).toBe(409)
    await expect(payload.delete({ collection: 'inventory-vouchers', id: v.id, user })).rejects.toThrow(/không xóa được/)
    const d = await draft({ type: 'stocktake', lines: [{ product: p.id, qty: 1 }] })
    expect((await cancel(d.id, 'Nháp')).status).toBe(409)
  })

  it('cancel then copy: the copy posts back to the same stock, value and sale cost, and the ledger only grows', async () => {
    const p = await product()
    await postPurchase(payload, user, [{ product: p.id, qty: 10, unitCost: 100000 }])
    const o = await newOrder(p.id, 2)
    await setStatus(o.id, 'confirmed')
    const second = await draft({
      type: 'purchase',
      supplier,
      invoiceSymbol: '1C26TAA',
      invoiceNo: '000123',
      invoiceDate: dayOnly(vnDayAgo(1)),
      docDate: vnDayAgo(0),
      lines: [{ product: p.id, qty: 10, unitCost: 130000, vatRate: 8, note: 'Lô 2' }],
    })
    expect((await post(second.id)).status).toBe(200)
    const before = await productOf(p.id)
    const saleOf = async () => (await active(p.id)).find((m) => m.reason === 'sale')
    const saleBefore = await saleOf()
    const countBefore = (await ledger(p.id)).length

    expect((await cancel(second.id, 'Sai số hóa đơn')).status).toBe(200)
    const c = await copy(second.id)
    expect(c.status).toBe(200)
    const copied = await voucherOf(c.body.id)
    expect(copied).toMatchObject({
      type: 'purchase',
      status: 'draft',
      supplier,
      invoiceSymbol: '1C26TAA',
      invoiceNo: '000123',
      invoiceDate: dayOnly(vnDayAgo(1)),
      lines: [{ product: p.id, qty: 10, unitCost: 130000, vatRate: 8, note: 'Lô 2' }],
      total: 1404000,
    })
    expect(copied.code ?? null).toBeNull()
    expect(copied.docDate.slice(0, 10)).toBe(vnDayAgo(0))

    expect((await post(copied.id)).status).toBe(200)
    expect(await productOf(p.id)).toMatchObject({ stockQty: before.stockQty, stockValue: before.stockValue, avgCost: before.avgCost })
    expect((await saleOf())?.valueChange).toBe(saleBefore?.valueChange)
    expect((await ledger(p.id)).length).toBe(countBefore + 2)
  })

  it('a copy keeps the document date of the voucher it redoes, unless that day is locked', async () => {
    const p = await product()
    const back = await postPurchase(payload, user, [{ product: p.id, qty: 1, unitCost: 1000 }], vnDayAgo(3))
    expect((await cancel(back.id, 'Sai giá')).status).toBe(200)
    const kept = await copy(back.id)
    expect((await voucherOf(kept.body.id)).docDate.slice(0, 10)).toBe(vnDayAgo(3))

    try {
      await payload.updateGlobal({ slug: 'site-settings', data: { lockedThrough: dayOnly(vnDayAgo(2)) }, overrideAccess: true })
      const today = await copy(back.id)
      expect((await voucherOf(today.body.id)).docDate.slice(0, 10)).toBe(vnDayAgo(0))
    } finally {
      await payload.updateGlobal({ slug: 'site-settings', data: { lockedThrough: null }, overrideAccess: true })
    }
    // Posting a cancelled voucher says so.
    expect(await post(back.id)).toEqual({ status: 409, body: { error: 'Phiếu đã hủy' } })
    // An id past int4 is refused before it reaches the database.
    expect(await post(9_999_999_999)).toEqual({ status: 400, body: { error: 'Mã phiếu không hợp lệ' } })
  })

  it('a backdated purchase slips in before a stocktake, which recounts its difference', async () => {
    const p = await product()
    await postPurchase(payload, user, [{ product: p.id, qty: 10, unitCost: 100000 }], vnDayAgo(3))
    const kk = await draft({ type: 'stocktake', docDate: vnDayAgo(1), lines: [{ product: p.id, qty: 8 }] })
    expect((await post(kk.id)).status).toBe(200)
    const kkRow = async () => (await ledger(p.id)).find((m) => m.voucher === kk.id)
    expect(await kkRow()).toMatchObject({ reason: 'stocktake', targetQty: 8, qtyChange: -2 })

    await postPurchase(payload, user, [{ product: p.id, qty: 5, unitCost: 100000 }], vnDayAgo(2))
    expect(await kkRow()).toMatchObject({ targetQty: 8, qtyChange: -7, qtyAfter: 8 })
    expect(await productOf(p.id)).toMatchObject({ stockQty: 8, stockValue: 800000 })
  })

  it('posting or cancelling on a locked day is refused', async () => {
    const p = await product()
    const old = await postPurchase(payload, user, [{ product: p.id, qty: 3, unitCost: 100000 }], vnDayAgo(3))
    try {
      await payload.updateGlobal({ slug: 'site-settings', data: { lockedThrough: dayOnly(vnDayAgo(2)) }, overrideAccess: true })
      const v = await draft({ type: 'purchase', supplier, docDate: vnDayAgo(3), lines: [{ product: p.id, qty: 1, unitCost: 100000 }] })
      const res = await post(v.id)
      expect(res.status).toBe(400)
      expect(res.body.error).toContain('đã khóa sổ')
      const kept = await voucherOf(v.id)
      expect(kept.status).toBe('draft')
      expect(kept.code ?? null).toBeNull()

      const undo = await cancel(old.id, 'Muộn')
      expect(undo.status).toBe(400)
      expect(undo.body.error).toContain('đã khóa sổ')
      expect((await voucherOf(old.id)).status).toBe('posted')
      expect(await productOf(p.id)).toMatchObject({ stockQty: 3, stockValue: 300000 })
    } finally {
      await payload.updateGlobal({ slug: 'site-settings', data: { lockedThrough: null }, overrideAccess: true })
    }
  })

  it('a voucher dated after today is refused', async () => {
    const p = await product()
    const v = await draft({ type: 'purchase', supplier, docDate: vnDayAgo(-1), lines: [{ product: p.id, qty: 1, unitCost: 1000 }] })
    expect(await post(v.id)).toEqual({ status: 400, body: { error: 'Ngày chứng từ không được sau hôm nay' } })
    expect(await ledger(p.id)).toEqual([])
  })

  it('a customer return: only on a completed order, up to what it sold, at the cost it sold at', async () => {
    const p = await product()
    await postPurchase(payload, user, [{ product: p.id, qty: 10, unitCost: 100000 }])
    const o = await newOrder(p.id, 2)
    await setStatus(o.id, 'confirmed')
    await postPurchase(payload, user, [{ product: p.id, qty: 10, unitCost: 130000 }])

    const one = await draft({ type: 'customer_return', order: o.id, lines: [{ product: p.id, qty: 1 }] })
    expect(await post(one.id)).toEqual({ status: 400, body: { error: 'Chỉ nhận hàng trả cho đơn đã hoàn thành' } })
    await setStatus(o.id, 'shipping')
    await setStatus(o.id, 'completed')

    const three = await draft({ type: 'customer_return', order: o.id, lines: [{ product: p.id, qty: 3 }] })
    expect(await post(three.id)).toEqual({ status: 400, body: { error: 'Số lượng trả vượt số đã bán (2)' } })

    const before = await productOf(p.id)
    expect((await post(one.id)).status).toBe(200)
    const row = (await ledger(p.id)).find((m) => m.voucher === one.id)
    expect(row).toMatchObject({ reason: 'customer_return', order: o.id, qtyChange: 1, valueChange: 100000 })
    expect(await productOf(p.id)).toMatchObject({ stockQty: before.stockQty + 1, stockValue: (before.stockValue ?? 0) + 100000, soldCount: 1 })

    const two = await draft({ type: 'customer_return', order: o.id, lines: [{ product: p.id, qty: 2 }] })
    expect(await post(two.id)).toEqual({ status: 400, body: { error: 'Số lượng trả vượt số đã bán (1)' } })
    // A cancelled return no longer counts: the whole order can come back.
    expect((await cancel(one.id, 'Khách đổi ý')).status).toBe(200)
    expect((await post(two.id)).status).toBe(200)
    expect(await productOf(p.id)).toMatchObject({ stockQty: before.stockQty + 2, stockValue: (before.stockValue ?? 0) + 200000, soldCount: 0 })
  })

  it('a completed order keeps its lines: an edit after a customer return is refused, stock stays put', async () => {
    const p = await product()
    await postPurchase(payload, user, [{ product: p.id, qty: 5, unitCost: 100000 }])
    const o = await newOrder(p.id, 2)
    await setStatus(o.id, 'confirmed')
    await setStatus(o.id, 'shipping')
    await setStatus(o.id, 'completed')
    const kt = await draft({ type: 'customer_return', order: o.id, lines: [{ product: p.id, qty: 1 }] })
    expect((await post(kt.id)).status).toBe(200)
    expect((await productOf(p.id)).stockQty).toBe(4)

    const saved = (await payload.findByID({ collection: 'orders', id: o.id, depth: 0, overrideAccess: true })).lines
    const edit = (lines: unknown[]) => payload.update({ collection: 'orders', id: o.id, data: { lines } as never, overrideAccess: true })
    const refused = { data: { errors: [{ message: COMPLETED_LINES_LOCKED }] } }
    await expect(edit(saved.map((l) => ({ ...l, qty: 1 })))).rejects.toMatchObject(refused)
    await expect(edit(saved.map((l) => ({ ...l, unitPrice: 1 })))).rejects.toMatchObject(refused)
    await expect(edit([])).rejects.toMatchObject(refused)
    await expect(edit([...saved, { product: p.id, nameSnapshot: 'x', unitPrice: 300000, qty: 1 }])).rejects.toMatchObject(refused)
    expect((await productOf(p.id)).stockQty).toBe(4)

    // Saving the same lines (an admin save of the note) still works.
    await payload.update({ collection: 'orders', id: o.id, data: { lines: saved, note: 'Khách hẹn đổi' } as never, overrideAccess: true })
    expect((await productOf(p.id)).stockQty).toBe(4)
  })

  it('an order with a ledger row on a locked day keeps its lines; its status still moves', async () => {
    const p = await product()
    await postPurchase(payload, user, [{ product: p.id, qty: 5, unitCost: 100000 }], vnDayAgo(3))
    const o = await newOrder(p.id, 2)
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date(`${vnDayAgo(2)}T14:00:00.000+07:00`))
      await setStatus(o.id, 'confirmed')
    } finally {
      vi.useRealTimers()
    }
    try {
      await payload.updateGlobal({ slug: 'site-settings', data: { lockedThrough: dayOnly(vnDayAgo(2)) }, overrideAccess: true })
      const saved = (await payload.findByID({ collection: 'orders', id: o.id, depth: 0, overrideAccess: true })).lines
      await expect(
        payload.update({ collection: 'orders', id: o.id, data: { lines: saved.map((l) => ({ ...l, unitPrice: 1 })) } as never, overrideAccess: true }),
      ).rejects.toMatchObject({ data: { errors: [{ message: PERIOD_LINES_LOCKED }] } })
      await setStatus(o.id, 'shipping')
      expect((await payload.findByID({ collection: 'orders', id: o.id, depth: 0, overrideAccess: true })).lines[0].unitPrice).toBe(300000)
      expect((await productOf(p.id)).stockQty).toBe(3)
    } finally {
      await payload.updateGlobal({ slug: 'site-settings', data: { lockedThrough: null }, overrideAccess: true })
    }
  })

  it('a backdated customer return lands after the sale it returns, and never on a day before it', async () => {
    const p = await product()
    await postPurchase(payload, user, [{ product: p.id, qty: 10, unitCost: 100000 }], vnDayAgo(3))
    // The sale happens at 14:00 Vietnam time yesterday; the return is keyed in today, dated yesterday.
    const o = await newOrder(p.id, 2)
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date(`${vnDayAgo(1)}T14:00:00.000+07:00`))
      await setStatus(o.id, 'confirmed')
    } finally {
      vi.useRealTimers()
    }
    await setStatus(o.id, 'shipping')
    await setStatus(o.id, 'completed')
    const sale = (await active(p.id)).find((m) => m.reason === 'sale')
    expect(sale?.occurredAt).toBe(new Date(`${vnDayAgo(1)}T14:00:00.000+07:00`).toISOString())
    // An expensive purchase between the opening stock and the sale's day moves the average away from the sale cost.
    await postPurchase(payload, user, [{ product: p.id, qty: 10, unitCost: 160000 }], vnDayAgo(2))
    const saleCost = (await active(p.id)).find((m) => m.reason === 'sale')?.valueChange as number
    expect(saleCost).toBe(-260000)

    const early = await draft({ type: 'customer_return', order: o.id, docDate: vnDayAgo(2), lines: [{ product: p.id, qty: 1 }] })
    const shown = vnDayAgo(1).split('-').reverse().join('/')
    expect(await post(early.id)).toEqual({ status: 400, body: { error: `Ngày trả hàng không được trước ngày bán (${shown})` } })

    const kt = await draft({ type: 'customer_return', order: o.id, docDate: vnDayAgo(1), lines: [{ product: p.id, qty: 1 }] })
    expect((await post(kt.id)).status).toBe(200)
    const row = (await ledger(p.id)).find((m) => m.voucher === kt.id)
    expect(row).toMatchObject({ occurredAt: sale?.occurredAt, qtyChange: 1, valueChange: 130000, qtyAfter: 19 })
  })

  it('a write-off needs a reason', async () => {
    const p = await product()
    const v = await draft({ type: 'write_off', lines: [{ product: p.id, qty: 1 }] })
    expect(await post(v.id)).toEqual({ status: 400, body: { error: 'Thiếu lý do xuất hủy' } })
    expect((await voucherOf(v.id)).status).toBe('draft')
  })

  it('a write-off or purchase return may not take more than the stock at its own position', async () => {
    const p = await product()
    await postPurchase(payload, user, [{ product: p.id, qty: 2, unitCost: 100000 }])
    const big = await draft({ type: 'write_off', reason: 'Vỡ', lines: [{ product: p.id, qty: 5 }] })
    expect(await post(big.id)).toEqual({ status: 400, body: { error: `Không đủ tồn để xuất: ${p.sku} còn 2` } })
    expect((await voucherOf(big.id)).status).toBe('draft')
    expect((await productOf(p.id)).stockQty).toBe(2)
    expect((await ledger(p.id)).filter((m) => m.voucher === big.id)).toHaveLength(0)

    const ok = await draft({ type: 'write_off', reason: 'Vỡ', lines: [{ product: p.id, qty: 2 }] })
    expect((await post(ok.id)).status).toBe(200)
    expect((await productOf(p.id)).stockQty).toBe(0)

    const tl = await draft({ type: 'purchase_return', supplier, lines: [{ product: p.id, qty: 1, unitCost: 100000 }] })
    expect(await post(tl.id)).toEqual({ status: 400, body: { error: `Không đủ tồn để xuất: ${p.sku} còn 0` } })
    expect((await productOf(p.id)).stockQty).toBe(0)
  })

  it('a write-off dated before the stock came in is refused at its own position', async () => {
    const p = await product()
    await postPurchase(payload, user, [{ product: p.id, qty: 3, unitCost: 100000 }], vnDayAgo(0))
    const xh = await draft({ type: 'write_off', reason: 'Vỡ', docDate: vnDayAgo(2), lines: [{ product: p.id, qty: 1 }] })
    const res = await post(xh.id)
    expect(res.status).toBe(400)
    expect(res.body.error).toBe(`Không đủ tồn để xuất: ${p.sku} còn 0`)
    expect((await productOf(p.id)).stockQty).toBe(3)
  })

  it('a purchase return without a unit cost takes it from its source purchase', async () => {
    const p = await product()
    const q = await product()
    const nm = await draft({ type: 'purchase', supplier, lines: [{ product: p.id, qty: 10, unitCost: 100000, vatRate: 10 }] })
    await post(nm.id)
    await postPurchase(payload, user, [{ product: p.id, qty: 10, unitCost: 130000 }])

    const tl = await draft({ type: 'purchase_return', supplier, sourceVoucher: nm.id, lines: [{ product: p.id, qty: 2 }] })
    expect((await post(tl.id)).status).toBe(200)
    expect((await ledger(p.id)).find((m) => m.voucher === tl.id)).toMatchObject({ reason: 'purchase_return', qtyChange: -2, unitCost: 100000, valueChange: -200000 })
    expect(await voucherOf(tl.id)).toMatchObject({ status: 'posted', lines: [{ product: p.id, qty: 2, unitCost: 100000 }], amount: 200000 })
    expect(await productOf(p.id)).toMatchObject({ stockQty: 18, stockValue: 2100000 })

    const stranger = await draft({ type: 'purchase_return', supplier, sourceVoucher: nm.id, lines: [{ product: q.id, qty: 1 }] })
    const res = await post(stranger.id)
    expect(res.status).toBe(400)
    expect(res.body.error).toBe(`Dòng 1: sản phẩm không có trên phiếu nhập gốc ${(await voucherOf(nm.id)).code}`)
  })

  it('reports the first problems of an incomplete voucher together', async () => {
    const p = await product()
    const v = await draft({ type: 'purchase', lines: [{ product: p.id, qty: 1 }, { product: p.id, qty: 2, unitCost: 5 }] })
    expect(await post(v.id)).toEqual({ status: 400, body: { error: 'Thiếu nhà cung cấp; Dòng 1: thiếu đơn giá; Sản phẩm lặp ở dòng 1, 2' } })
  })
})
