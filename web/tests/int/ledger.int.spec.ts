import { createLocalReq, getPayload, type Payload } from 'payload'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { recordMovements, reverseVoucherMovements, type NewMovement } from '@/lib/inventory/ledger'
import { inTransaction } from '@/lib/inventory/tx'
import { vnDay } from '@/lib/inventory/voucherTypes'
import type { StockMovement, User } from '@/payload-types'

let payload: Payload
let user: User & { collection: 'users' }
const run = Date.now().toString(36)
let seq = 0
const DAY = 86400_000

/** An instant `n` days before now. */
const daysAgo = (n: number) => new Date(Date.now() - n * DAY).toISOString()
/** A Payload dayOnly value for the Vietnam day `n` days before today (the admin picker stores 12:00 UTC). */
const vnDate = (n: number) => `${vnDay(new Date(Date.now() - n * DAY))}T12:00:00.000Z`

// Every product a test makes is checked against its ledger once the test is over.
let touched: number[] = []

async function product(over: Record<string, unknown> = {}) {
  const p = await payload.create({
    collection: 'products',
    data: { name: `SK ${run}-${seq}`, sku: `SK-${run}-${seq++}`, price: 100000, status: 'published', stockQty: 0, ...over } as never,
    overrideAccess: true,
    context: { skipRevalidate: true },
  })
  touched.push(p.id)
  return p
}

const productOf = (id: number) => payload.findByID({ collection: 'products', id, overrideAccess: true, depth: 0 })

const newOrder = (productId: number, qty: number) =>
  payload.create({
    collection: 'orders',
    data: { source: 'store', customerName: 'Khách', payment: 'cod', lines: [{ product: productId, nameSnapshot: 'x', unitPrice: 300000, qty }] } as never,
    overrideAccess: true,
  })
const setStatus = (id: number, status: 'confirmed' | 'cancelled') => payload.update({ collection: 'orders', id, data: { status }, overrideAccess: true })

async function record(moves: NewMovement[]) {
  const req = await createLocalReq({ user, context: { skipRevalidate: true } }, payload)
  await inTransaction(req, (tx) => recordMovements(tx, moves))
}
const purchase = (productId: number, qty: number, unitCost: number, occurredAt = new Date().toISOString(), voucher?: number) =>
  record([{ product: productId, kind: 'purchase', qtyChange: qty, unitCost, occurredAt, voucher }])

/** The product's ledger in chain order: (occurredAt, id). */
async function ledger(productId: number): Promise<StockMovement[]> {
  const docs = (await payload.find({ collection: 'stock-movements', where: { product: { equals: productId } }, pagination: false, depth: 0, overrideAccess: true })).docs
  return docs.sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt) || a.id - b.id)
}
const active = async (productId: number) => (await ledger(productId)).filter((m) => !m.cancelled)
const byReason = async (productId: number, reason: StockMovement['reason']) => (await active(productId)).filter((m) => m.reason === reason)

describe('stock ledger service', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    const u = await payload.create({ collection: 'users', data: { email: `sk-${run}@test.local`, password: 'Passw0rd!x', name: 'SK' } })
    user = { ...u, collection: 'users' }
  })
  afterEach(async () => {
    const ids = touched
    touched = []
    for (const id of ids) {
      const p = await productOf(id)
      const rows = await active(id)
      expect(rows.reduce((s, m) => s + m.qtyChange, 0), `Σ qtyChange of product ${id}`).toBe(p.stockQty)
      expect(rows.at(-1)?.qtyAfter ?? 0, `last qtyAfter of product ${id}`).toBe(p.stockQty)
      expect(rows.at(-1)?.valueAfter ?? 0, `last valueAfter of product ${id}`).toBe(p.stockValue)
    }
  })
  afterAll(async () => {
    await payload.updateGlobal({ slug: 'site-settings', data: { lockedThrough: null }, overrideAccess: true })
  })

  it('a product created with stock gets an opening row at cost 0', async () => {
    const p = await product({ stockQty: 5 })
    const rows = await ledger(p.id)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ reason: 'opening', targetQty: 5, qtyChange: 5, unitCost: 0, note: 'Tồn ban đầu', qtyAfter: 5, valueAfter: 0, costMissing: true })
    expect(await productOf(p.id)).toMatchObject({ stockQty: 5, stockValue: 0, avgCost: 0 })
  })

  it('a confirmed order issues at the moving average cost', async () => {
    const p = await product()
    await purchase(p.id, 10, 100000)
    const o = await newOrder(p.id, 2)
    await setStatus(o.id, 'confirmed')
    const sales = await byReason(p.id, 'sale')
    expect(sales).toHaveLength(1)
    expect(sales[0]).toMatchObject({ qtyChange: -2, unitCost: 100000, valueChange: -200000, qtyAfter: 8, valueAfter: 800000, order: o.id })
    expect(await productOf(p.id)).toMatchObject({ stockQty: 8, stockValue: 800000, avgCost: 100000, soldCount: 2 })
  })

  it('cancelling an order restores at the cost the order was sold at', async () => {
    const p = await product()
    await purchase(p.id, 10, 100000)
    const o = await newOrder(p.id, 2)
    await setStatus(o.id, 'confirmed')
    await purchase(p.id, 10, 130000)
    await setStatus(o.id, 'cancelled')
    const restores = await byReason(p.id, 'cancel_restore')
    expect(restores).toHaveLength(1)
    expect(restores[0]).toMatchObject({ qtyChange: 2, valueChange: 200000, qtyAfter: 20, valueAfter: 2300000, avgAfter: 115000 })
    expect(await productOf(p.id)).toMatchObject({ stockQty: 20, stockValue: 2300000, avgCost: 115000, soldCount: 0 })
  })

  it('a backdated purchase re-costs the sales after it', async () => {
    const p = await product()
    await purchase(p.id, 10, 100000, daysAgo(3))
    const o = await newOrder(p.id, 2)
    await setStatus(o.id, 'confirmed')
    expect((await byReason(p.id, 'sale'))[0].valueChange).toBe(-200000)
    await purchase(p.id, 10, 130000, daysAgo(2))
    const sale = (await byReason(p.id, 'sale'))[0]
    expect(sale).toMatchObject({ unitCost: 115000, valueChange: -230000, qtyAfter: 18, valueAfter: 2070000 })
    expect(await productOf(p.id)).toMatchObject({ stockQty: 18, stockValue: 2070000, avgCost: 115000 })
  })

  it('selling below zero marks the cost missing, and the next purchase books the gap as a COGS adjustment', async () => {
    const p = await product({ allowPreorder: true })
    const o = await newOrder(p.id, 2)
    await setStatus(o.id, 'confirmed')
    expect((await byReason(p.id, 'sale'))[0]).toMatchObject({ qtyChange: -2, valueChange: 0, costMissing: true, qtyAfter: -2 })
    await purchase(p.id, 5, 200000)
    expect((await byReason(p.id, 'purchase'))[0]).toMatchObject({ valueChange: 1000000, cogsAdjust: -400000, qtyAfter: 3, valueAfter: 600000 })
    expect(await productOf(p.id)).toMatchObject({ stockQty: 3, stockValue: 600000, avgCost: 200000 })
  })

  it('refuses rows dated on or before the lock date and writes nothing', async () => {
    const p = await product()
    try {
      await payload.updateGlobal({ slug: 'site-settings', data: { lockedThrough: vnDate(5) }, overrideAccess: true })
      const shown = vnDay(vnDate(5)).split('-').reverse().join('/')
      await expect(purchase(p.id, 1, 100000, daysAgo(6))).rejects.toThrow(`Ngày chứng từ đã khóa sổ (đến ${shown})`)
      await expect(purchase(p.id, 1, 100000, daysAgo(5))).rejects.toThrow('đã khóa sổ')
      expect(await ledger(p.id)).toEqual([])
      expect(await productOf(p.id)).toMatchObject({ stockQty: 0, stockValue: 0 })
      await purchase(p.id, 1, 100000, daysAgo(4))
      expect(await productOf(p.id)).toMatchObject({ stockQty: 1, stockValue: 100000 })
    } finally {
      await payload.updateGlobal({ slug: 'site-settings', data: { lockedThrough: null }, overrideAccess: true })
    }
  })

  it('stockQty cannot be written through a product update, even with overrideAccess', async () => {
    const p = await product()
    await purchase(p.id, 4, 100000)
    await expect(
      payload.update({ collection: 'products', id: p.id, data: { stockQty: 9 }, overrideAccess: true, context: { skipRevalidate: true } }),
    ).rejects.toMatchObject({ data: { errors: [{ message: 'Tồn kho chỉ đổi qua phiếu kho' }] } })
    expect((await productOf(p.id)).stockQty).toBe(4)
  })

  it('reversing a voucher cancels its rows with reversal rows and re-costs what came after', async () => {
    const p = await product()
    const v = await payload.create({
      collection: 'inventory-vouchers',
      data: { type: 'purchase', lines: [{ product: p.id, qty: 10, unitCost: 100000 }] } as never,
      overrideAccess: true,
    })
    const at = daysAgo(2)
    await record([
      { product: p.id, kind: 'purchase', qtyChange: 5, unitCost: 100000, occurredAt: at, voucher: v.id },
      { product: p.id, kind: 'purchase', qtyChange: 5, unitCost: 120000, occurredAt: at, voucher: v.id },
    ])
    const o = await newOrder(p.id, 2)
    await setStatus(o.id, 'confirmed')
    expect((await byReason(p.id, 'sale'))[0]).toMatchObject({ valueChange: -220000, costMissing: false })
    const originals = await byReason(p.id, 'purchase')

    const req = await createLocalReq({ user, context: { skipRevalidate: true } }, payload)
    await inTransaction(req, (tx) => reverseVoucherMovements(tx, v.id))

    const rows = await ledger(p.id)
    expect(rows).toHaveLength(5) // nothing deleted: 2 originals, 2 reversals, 1 sale
    for (const orig of originals) {
      expect(rows.find((m) => m.id === orig.id)).toMatchObject({ cancelled: true })
      const reversal = rows.find((m) => m.reverses === orig.id)
      expect(reversal).toMatchObject({
        product: p.id,
        reason: 'purchase',
        voucher: v.id,
        occurredAt: orig.occurredAt,
        qtyChange: -orig.qtyChange,
        valueChange: -(orig.valueChange as number),
        cancelled: true,
      })
      expect((reversal?.cogsAdjust ?? 0) + (orig.cogsAdjust ?? 0)).toBe(0)
    }
    const live = await active(p.id)
    expect(live.map((m) => m.reason)).toEqual(['sale'])
    expect(live[0]).toMatchObject({ unitCost: 0, valueChange: 0, costMissing: true, qtyAfter: -2, valueAfter: 0 })
    expect(await productOf(p.id)).toMatchObject({ stockQty: -2, stockValue: 0 })
  })

  it('concurrent confirms on one product each take the average cost and keep the chain whole', async () => {
    const p = await product()
    await purchase(p.id, 10, 100000)
    await purchase(p.id, 10, 130000)
    const orders = await Promise.all(Array.from({ length: 8 }, () => newOrder(p.id, 1)))
    await Promise.all(orders.map((o) => setStatus(o.id, 'confirmed')))
    const sales = await byReason(p.id, 'sale')
    expect(sales.map((s) => s.valueChange)).toEqual(Array(8).fill(-115000))
    expect(await productOf(p.id)).toMatchObject({ stockQty: 12, stockValue: 1380000, avgCost: 115000, soldCount: 8 })
  })

  it('ledger rows cannot be deleted or edited outside the ledger service, not even with overrideAccess', async () => {
    const p = await product()
    await purchase(p.id, 3, 100000)
    const [row] = await ledger(p.id)
    await expect(payload.delete({ collection: 'stock-movements', id: row.id, overrideAccess: true })).rejects.toThrow()
    await expect(payload.update({ collection: 'stock-movements', id: row.id, data: { qtyChange: 99 }, overrideAccess: true })).rejects.toThrow()
    expect((await ledger(p.id))[0]).toMatchObject({ id: row.id, qtyChange: 3 })
  })
})
