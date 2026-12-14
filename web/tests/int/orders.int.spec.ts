import { createLocalReq, getPayload, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import { checkoutEndpoint } from '@/endpoints/checkout'
import { orderLookupEndpoint } from '@/endpoints/orderLookup'
import { inquiryEndpoint } from '@/endpoints/inquiry'

let payload: Payload
const run = Date.now().toString(36)
let seq = 0
const randIp = () => `${100 + Math.floor(Math.random() * 100)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`
const uuid = () => crypto.randomUUID()
// Unique valid VN mobile per call so rate limits never bleed between tests.
const phone = () => `09${String(Date.now() % 1e5).padStart(5, '0')}${String(seq++ % 1000).padStart(3, '0')}`

async function call(
  endpoint: { handler: (req: never) => Promise<Response> | Response },
  opts: { body?: unknown; query?: Record<string, string>; headers?: Record<string, string>; method?: string } = {},
) {
  const req = await createLocalReq({}, payload)
  Object.assign(req, {
    method: opts.method ?? 'POST',
    headers: new Headers(opts.headers ?? { 'x-forwarded-for': randIp() }),
    json: async () => opts.body,
    searchParams: new URLSearchParams(opts.query ?? {}),
    query: opts.query ?? {},
  })
  const res = await endpoint.handler(req as never)
  return { status: res.status, body: (await res.json()) as Record<string, any> } // eslint-disable-line @typescript-eslint/no-explicit-any
}

async function product(over: Record<string, unknown> = {}) {
  return payload.create({
    collection: 'products',
    data: {
      name: `SP ${run}-${seq++}`,
      sku: `O-${run}-${seq++}-${Math.random().toString(36).slice(2, 7)}`,
      price: 100000,
      status: 'published',
      stockQty: 5,
      ...over,
    } as never,
    overrideAccess: true,
    context: { skipRevalidate: true },
  })
}

const checkoutBody = (productId: string | number, over: Record<string, unknown> = {}) => ({
  idempotencyKey: uuid(),
  customerName: 'Khách Test',
  phone: phone(),
  payment: 'cod',
  lines: [{ productId: String(productId), qty: 2 }],
  ...over,
})

async function newOrder(p: { id: number | string }, qty = 2, over: Record<string, unknown> = {}) {
  return payload.create({
    collection: 'orders',
    data: {
      source: 'web',
      customerName: 'Khách',
      phone: phone(),
      payment: 'cod',
      lines: [{ product: p.id, nameSnapshot: 'x', unitPrice: 100000, qty }],
      ...over,
    } as never,
    overrideAccess: true,
  })
}

const movements = async (productId: number | string) =>
  (await payload.find({ collection: 'stock-movements', where: { product: { equals: productId } }, overrideAccess: true, pagination: false, sort: 'createdAt' })).docs
const stockOf = async (id: number | string) =>
  (await payload.findByID({ collection: 'products', id, overrideAccess: true })).stockQty

describe('orders', () => {
  beforeAll(async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }))))
    payload = await getPayload({ config })
  })
  afterEach(() => {
    delete process.env.SHOW_SAMPLE
  })
  afterAll(() => {
    vi.unstubAllGlobals()
  })

  it('checkout creates order with server prices', async () => {
    const p = await product({ price: 150000 })
    const r = await call(checkoutEndpoint, {
      body: { ...checkoutBody(p.id), lines: [{ productId: String(p.id), qty: 2, unitPrice: 1 }] },
    })
    expect(r.status).toBe(201)
    expect(r.body.total).toBe(300000)
    expect(r.body.payment).toBe('cod')
    const o = (await payload.find({ collection: 'orders', where: { code: { equals: r.body.code } }, overrideAccess: true })).docs[0]
    expect(o.lines?.[0].unitPrice).toBe(150000)
    expect(o.total).toBe(300000)
    expect(o.status).toBe('new')
  })

  it('contact-for-price product orders at unitPrice 0 and bank transfer returns vietqrUrl only with bank set', async () => {
    const p = await product({ price: null, contactForPrice: true })
    const r = await call(checkoutEndpoint, { body: checkoutBody(p.id, { payment: 'bank_transfer' }) })
    expect(r.status).toBe(201)
    expect(r.body.total).toBe(0)
    const o = (await payload.find({ collection: 'orders', where: { code: { equals: r.body.code } }, overrideAccess: true })).docs[0]
    expect(o.lines?.[0].unitPrice).toBe(0)
    await payload.updateGlobal({
      slug: 'site-settings',
      data: { bank: { bankId: 'VCB', accountNo: '123', accountName: 'CUA HANG' } },
      overrideAccess: true,
    })
    const p2 = await product({ price: 50000 })
    const r2 = await call(checkoutEndpoint, { body: checkoutBody(p2.id, { payment: 'bank_transfer' }) })
    expect(r2.body.vietqrUrl).toContain('img.vietqr.io/image/VCB-123-')
    const r3 = await call(checkoutEndpoint, { body: checkoutBody(p2.id, { payment: 'cod' }) })
    expect(r3.body.vietqrUrl).toBeUndefined()
  })

  it('rejects tampered price and unknown product', async () => {
    const draft = await product({ status: 'draft' })
    const ok = await product()
    const sample = await product({ isSample: true })
    const unknown = await call(checkoutEndpoint, { body: checkoutBody('99999999') })
    expect(unknown.status).toBe(400)
    expect(unknown.body.lineErrors[0].reason).toBe('not_found')
    const junk = await call(checkoutEndpoint, { body: checkoutBody('abc') })
    expect(junk.body.lineErrors[0].reason).toBe('not_found')
    const d = await call(checkoutEndpoint, { body: checkoutBody(draft.id) })
    expect(d.status).toBe(400)
    expect(d.body.lineErrors[0].reason).toBe('unavailable')
    const s = await call(checkoutEndpoint, { body: checkoutBody(sample.id) })
    expect(s.body.lineErrors[0].reason).toBe('unavailable')
    process.env.SHOW_SAMPLE = '1'
    expect((await call(checkoutEndpoint, { body: checkoutBody(sample.id) })).status).toBe(201)
    for (const qty of [0, 100]) {
      const q = await call(checkoutEndpoint, { body: checkoutBody(ok.id, { lines: [{ productId: String(ok.id), qty }] }) })
      expect(q.status).toBe(400)
    }
    // duplicate lines merge, and merged qty over 99 is rejected
    const dup = await call(checkoutEndpoint, {
      body: checkoutBody(ok.id, { lines: [{ productId: String(ok.id), qty: 60 }, { productId: String(ok.id), qty: 50 }] }),
    })
    expect(dup.status).toBe(400)
    const merged = await call(checkoutEndpoint, {
      body: checkoutBody(ok.id, { lines: [{ productId: String(ok.id), qty: 1 }, { productId: String(ok.id), qty: 2 }] }),
    })
    expect(merged.status).toBe(201)
    expect(merged.body.total).toBe(300000)
    // honeypot
    const hp = await call(checkoutEndpoint, { body: checkoutBody(ok.id, { website: 'http://spam' }) })
    expect(hp.status).toBe(400)
  })

  it('same idempotency key returns same order', async () => {
    const p = await product()
    const body = checkoutBody(p.id)
    const a = await call(checkoutEndpoint, { body })
    const b = await call(checkoutEndpoint, { body })
    expect(a.status).toBe(201)
    expect(b.status).toBe(201)
    expect(b.body.code).toBe(a.body.code)
    const n = await payload.count({ collection: 'orders', where: { idempotencyKey: { equals: body.idempotencyKey } }, overrideAccess: true })
    expect(n.totalDocs).toBe(1)
  })

  it('concurrent calls with the same key create one order', async () => {
    const p = await product()
    const body = checkoutBody(p.id)
    const [a, b] = await Promise.all([call(checkoutEndpoint, { body }), call(checkoutEndpoint, { body })])
    expect([a.status, b.status]).toEqual([201, 201])
    expect(a.body.code).toBe(b.body.code)
    const n = await payload.count({ collection: 'orders', where: { idempotencyKey: { equals: body.idempotencyKey } }, overrideAccess: true })
    expect(n.totalDocs).toBe(1)
  })

  it('invalid phone returns field error', async () => {
    const p = await product()
    const r = await call(checkoutEndpoint, { body: checkoutBody(p.id, { phone: '123' }) })
    expect(r.status).toBe(400)
    expect(r.body.fieldErrors.phone).toBeTruthy()
  })

  it('phone is optional for zalo/store orders but never stored as a placeholder', async () => {
    const p = await product()
    for (const source of ['zalo', 'store']) {
      const o = await payload.create({
        collection: 'orders',
        data: { source, status: 'confirmed', customerName: 'Khách lẻ', payment: 'cod', lines: [{ product: p.id, nameSnapshot: 'x', unitPrice: 1000, qty: 1 }] } as never,
        overrideAccess: true,
      })
      expect(o.phone ?? null).toBeNull()
    }
    const blank = await payload.create({
      collection: 'orders',
      data: { source: 'store', customerName: 'k', phone: '  ', payment: 'cod', lines: [{ product: p.id, nameSnapshot: 'x', unitPrice: 1000, qty: 1 }] } as never,
      overrideAccess: true,
    })
    expect(blank.phone ?? null).toBeNull()
  })

  it('web orders require a phone and 0000000000 is invalid everywhere', async () => {
    const p = await product()
    const base = { customerName: 'k', payment: 'cod', lines: [{ product: p.id, nameSnapshot: 'x', unitPrice: 1000, qty: 1 }] }
    await expect(payload.create({ collection: 'orders', data: { ...base, source: 'web' } as never, overrideAccess: true })).rejects.toThrow()
    for (const source of ['web', 'zalo', 'store']) {
      await expect(payload.create({ collection: 'orders', data: { ...base, source, phone: '0000000000' } as never, overrideAccess: true })).rejects.toThrow()
    }
    const r = await call(checkoutEndpoint, { body: checkoutBody(p.id, { phone: '0000000000' }) })
    expect(r.status).toBe(400)
    expect(r.body.fieldErrors.phone).toBeTruthy()
  })

  it('confirm deducts stock once', async () => {
    const p = await product({ stockQty: 5 })
    const o = await newOrder(p, 2)
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'confirmed' }, overrideAccess: true })
    expect(await stockOf(p.id)).toBe(3)
    const m = await movements(p.id)
    const sales = m.filter((x) => x.reason === 'sale')
    expect(sales).toHaveLength(1)
    expect(sales[0].qtyChange).toBe(-2)
    expect(m.filter((x) => x.reason === 'manual_adjust').map((x) => x.note)).toEqual(['Tồn ban đầu'])
    const sold = (await payload.findByID({ collection: 'products', id: p.id, overrideAccess: true })).soldCount
    expect(sold).toBe(2)
    const confirmed = await payload.findByID({ collection: 'orders', id: o.id, overrideAccess: true })
    expect(confirmed.confirmedAt).toBeTruthy()
    await payload.update({ collection: 'orders', id: o.id, data: { note: 'sửa ghi chú' }, overrideAccess: true })
    expect(await stockOf(p.id)).toBe(3)
    expect((await movements(p.id)).filter((x) => x.reason === 'sale')).toHaveLength(1)
  })

  it('order-driven stock change does not need a stockNote', async () => {
    const p = await product({ stockQty: 4 })
    const o = await newOrder(p, 1)
    await expect(
      payload.update({ collection: 'orders', id: o.id, data: { status: 'confirmed' }, overrideAccess: true }),
    ).resolves.toBeTruthy()
    const m = await movements(p.id)
    expect(m.filter((x) => x.reason === 'sale')).toHaveLength(1)
    expect(m.filter((x) => x.reason === 'manual_adjust')).toHaveLength(1) // only the initial one
  })

  it('order created directly as confirmed deducts stock', async () => {
    const p = await product({ stockQty: 5 })
    const o = await newOrder(p, 2, { status: 'confirmed', source: 'store' })
    expect(await stockOf(p.id)).toBe(3)
    expect(o.confirmedAt).toBeTruthy()
    expect((await movements(p.id)).filter((x) => x.reason === 'sale')).toHaveLength(1)
  })

  it('cancel after confirm restores stock', async () => {
    const p = await product({ stockQty: 5 })
    const o = await newOrder(p, 2)
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'confirmed' }, overrideAccess: true })
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'cancelled' }, overrideAccess: true })
    expect(await stockOf(p.id)).toBe(5)
    const m = await movements(p.id)
    expect(m.find((x) => x.reason === 'cancel_restore')?.qtyChange).toBe(2)
    expect((await payload.findByID({ collection: 'products', id: p.id, overrideAccess: true })).soldCount).toBe(0)
    await expect(
      payload.update({ collection: 'orders', id: o.id, data: { status: 'confirmed' }, overrideAccess: true }),
    ).rejects.toThrow()
    expect(await stockOf(p.id)).toBe(5)
  })

  it('cancelling an order that was never confirmed leaves stock alone', async () => {
    const p = await product({ stockQty: 5 })
    const o = await newOrder(p, 2)
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'cancelled' }, overrideAccess: true })
    expect(await stockOf(p.id)).toBe(5)
    expect((await movements(p.id)).filter((x) => x.reason !== 'manual_adjust')).toHaveLength(0)
  })

  it('confirm may go negative', async () => {
    const p = await product({ stockQty: 0 })
    const o = await newOrder(p, 1)
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'confirmed' }, overrideAccess: true })
    expect(await stockOf(p.id)).toBe(-1)
  })

  it('illegal transition message and tracking code rule', async () => {
    const p = await product({ stockQty: 5 })
    const o = await newOrder(p, 1, { address: '1 Lê Lợi' })
    await expect(
      payload.update({ collection: 'orders', id: o.id, data: { status: 'completed' }, overrideAccess: true }),
    ).rejects.toMatchObject({ data: { errors: [{ message: 'Không thể chuyển từ new sang completed' }] } })
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'confirmed' }, overrideAccess: true })
    await expect(
      payload.update({ collection: 'orders', id: o.id, data: { status: 'shipping' }, overrideAccess: true }),
    ).rejects.toThrow()
    const s = await payload.update({
      collection: 'orders',
      id: o.id,
      data: { status: 'shipping', trackingCode: 'VN123' },
      overrideAccess: true,
    })
    expect(s.status).toBe('shipping')
  })

  it('manual stockQty edit logs movement', async () => {
    const p = await product({ stockQty: 5 })
    await expect(
      payload.update({ collection: 'products', id: p.id, data: { stockQty: 8 }, overrideAccess: true, context: { skipRevalidate: true } }),
    ).rejects.toThrow()
    await payload.update({
      collection: 'products',
      id: p.id,
      data: { stockQty: 8, stockNote: 'Nhập thêm' },
      overrideAccess: true,
      context: { skipRevalidate: true },
    })
    const m = (await movements(p.id)).filter((x) => x.reason === 'manual_adjust')
    expect(m.map((x) => [x.qtyChange, x.note])).toEqual([
      [5, 'Tồn ban đầu'],
      [3, 'Nhập thêm'],
    ])
  })

  it('lookup hides address and rejects wrong code', async () => {
    const p = await product({ price: 70000 })
    const ph = phone()
    const c = await call(checkoutEndpoint, {
      body: checkoutBody(p.id, { phone: ph, address: '12 Nguyễn Huệ', note: 'giao giờ hc', customerName: 'Bí Mật' }),
    })
    const q = (code: string, phoneArg: string) =>
      call(orderLookupEndpoint, { method: 'GET', query: { phone: phoneArg, code }, headers: { 'x-forwarded-for': `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` } })
    const ok = await q(c.body.code, ph.replace(/^0/, '+84'))
    expect(ok.status).toBe(200)
    expect(Object.keys(ok.body).sort()).toEqual(['code', 'createdAt', 'lines', 'payment', 'status', 'total'])
    expect(ok.body.lines[0]).toEqual({ name: p.name, qty: 2, unitPrice: 70000 })
    expect(JSON.stringify(ok.body)).not.toMatch(/Nguyễn Huệ|Bí Mật|giao giờ/)
    expect((await q('QK000000-ZZZZ', ph)).status).toBe(404)
    expect((await q(c.body.code, '0900000000')).body).toEqual({ error: 'not_found' })
    expect((await q(c.body.code, 'abc')).status).toBe(404)
  })

  it('lookup rate limits per ip', async () => {
    const h = { 'x-forwarded-for': `172.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}, 10.1.1.1` }
    for (let i = 0; i < 10; i++) {
      const r = await call(orderLookupEndpoint, { method: 'GET', query: { phone: '0900000001', code: 'X' }, headers: h })
      expect(r.status).toBe(404)
    }
    const r = await call(orderLookupEndpoint, { method: 'GET', query: { phone: '0900000001', code: 'X' }, headers: h })
    expect(r.status).toBe(429)
    expect(r.body).toEqual({ error: 'rate_limited' })
  })

  it('rate limits checkout by phone', async () => {
    const p = await product()
    const ph = phone()
    for (let i = 0; i < 5; i++) {
      expect((await call(checkoutEndpoint, { body: checkoutBody(p.id, { phone: ph }) })).status).toBe(201)
    }
    const r = await call(checkoutEndpoint, { body: checkoutBody(p.id, { phone: ph }) })
    expect(r.status).toBe(429)
    expect(r.body).toEqual({ error: 'rate_limited' })
  })

  it('denies public REST access to orders, inquiries, stock-movements, request-logs', async () => {
    for (const collection of ['orders', 'inquiries', 'stock-movements', 'request-logs'] as const) {
      await expect(payload.find({ collection, overrideAccess: false })).rejects.toThrow()
    }
    await expect(
      payload.create({
        collection: 'orders',
        overrideAccess: false,
        data: { customerName: 'x', phone: '0912345678', payment: 'cod', lines: [] } as never,
      }),
    ).rejects.toThrow()
  })

  it('concurrent confirm deducts once', async () => {
    const p = await product({ stockQty: 5 })
    const o = await newOrder(p, 2)
    await Promise.allSettled([
      payload.update({ collection: 'orders', id: o.id, data: { status: 'confirmed' }, overrideAccess: true }),
      payload.update({ collection: 'orders', id: o.id, data: { status: 'confirmed' }, overrideAccess: true }),
    ])
    expect(await stockOf(p.id)).toBe(3)
    expect((await movements(p.id)).filter((x) => x.reason === 'sale')).toHaveLength(1)
    expect((await payload.findByID({ collection: 'products', id: p.id, overrideAccess: true })).soldCount).toBe(2)
  })

  it('concurrent cancel restores once', async () => {
    const p = await product({ stockQty: 5 })
    const o = await newOrder(p, 2)
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'confirmed' }, overrideAccess: true })
    await Promise.allSettled([
      payload.update({ collection: 'orders', id: o.id, data: { status: 'cancelled' }, overrideAccess: true }),
      payload.update({ collection: 'orders', id: o.id, data: { status: 'cancelled' }, overrideAccess: true }),
    ])
    expect(await stockOf(p.id)).toBe(5)
    expect((await movements(p.id)).filter((x) => x.reason === 'cancel_restore')).toHaveLength(1)
  })

  it('concurrent confirm and cancel keep ledger consistent', async () => {
    for (let i = 0; i < 5; i++) {
      const p = await product({ stockQty: 5 })
      const o = await newOrder(p, 2)
      const results = await Promise.allSettled([
        payload.update({ collection: 'orders', id: o.id, data: { status: 'confirmed' }, overrideAccess: true }),
        payload.update({ collection: 'orders', id: o.id, data: { status: 'cancelled' }, overrideAccess: true }),
      ])
      const final = await payload.findByID({ collection: 'orders', id: o.id, overrideAccess: true })
      const m = (await movements(p.id)).filter((x) => x.reason !== 'manual_adjust')
      const net = m.reduce((n, x) => n + x.qtyChange, 0)
      expect(['cancelled', 'confirmed']).toContain(final.status)
      if (final.status === 'cancelled') {
        expect(await stockOf(p.id)).toBe(5)
        expect(net).toBe(0)
      } else {
        // cancelled -> confirmed must never happen, so confirmed only if cancel was the rejected one
        expect(results[1].status).toBe('rejected')
        expect(await stockOf(p.id)).toBe(3)
        expect(m.filter((x) => x.reason === 'sale')).toHaveLength(1)
        expect(net).toBe(-2)
      }
      for (const r of results) {
        if (r.status === 'rejected') expect(String(JSON.stringify((r.reason as any)?.data ?? r.reason))).toMatch(/Không thể chuyển/) // eslint-disable-line @typescript-eslint/no-explicit-any
      }
    }
  })

  it('cancel restores ledger amount even if lines were edited', async () => {
    const p = await product({ stockQty: 5 })
    const o = await newOrder(p, 2)
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'confirmed' }, overrideAccess: true })
    await payload.update({
      collection: 'orders',
      id: o.id,
      data: { lines: [{ product: p.id, nameSnapshot: 'x', unitPrice: 100000, qty: 5 }] },
      overrideAccess: true,
    })
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'cancelled' }, overrideAccess: true })
    expect(await stockOf(p.id)).toBe(5)
    expect((await payload.findByID({ collection: 'products', id: p.id, overrideAccess: true })).soldCount).toBe(0)
  })

  it('rate limits checkout by ip', async () => {
    const p = await product()
    const h = { 'x-forwarded-for': randIp() }
    const keyed = checkoutBody(p.id)
    expect((await call(checkoutEndpoint, { body: keyed, headers: h })).status).toBe(201)
    for (let i = 0; i < 9; i++) {
      expect((await call(checkoutEndpoint, { body: checkoutBody(p.id), headers: h })).status).toBe(201)
    }
    const body = checkoutBody(p.id)
    const r = await call(checkoutEndpoint, { body, headers: h })
    expect(r).toMatchObject({ status: 429, body: { error: 'rate_limited' } })
    const n = await payload.count({ collection: 'orders', where: { idempotencyKey: { equals: body.idempotencyKey } }, overrideAccess: true })
    expect(n.totalDocs).toBe(0)
    // an idempotent replay from the limited IP is still served and does not count
    expect((await call(checkoutEndpoint, { body: keyed, headers: h })).status).toBe(201)
  })

  it('rate limits inquiries by ip and phone', async () => {
    const h = { 'x-forwarded-for': randIp() }
    const ph = phone()
    const b = (p: string) => ({ type: 'quote', customerName: 'Lan', phone: p })
    for (let i = 0; i < 3; i++) expect((await call(inquiryEndpoint, { body: b(ph) })).status).toBe(201)
    expect((await call(inquiryEndpoint, { body: b(ph) })).status).toBe(429)
    for (let i = 0; i < 5; i++) expect((await call(inquiryEndpoint, { body: b(phone()), headers: h })).status).toBe(201)
    expect((await call(inquiryEndpoint, { body: b(phone()), headers: h })).body).toEqual({ error: 'rate_limited' })
  })

  it('inquiry submit validates and stores', async () => {
    const ok = await call(inquiryEndpoint, { body: { type: 'build', customerName: 'Lan', phone: phone(), budget: 15000000, needs: 'Chơi game' } })
    expect(ok.status).toBe(201)
    const bad = await call(inquiryEndpoint, { body: { type: 'build', customerName: 'Lan', phone: '12' } })
    expect(bad.status).toBe(400)
    expect(bad.body.fieldErrors.phone).toBeTruthy()
    const n = await payload.count({ collection: 'inquiries', overrideAccess: true })
    expect(n.totalDocs).toBeGreaterThan(0)
  })
})
