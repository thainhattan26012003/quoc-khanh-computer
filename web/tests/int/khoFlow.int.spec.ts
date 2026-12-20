/**
 * One product through every kind of stock change, in the order a shop meets them, with the books checked after
 * each step: the product's own numbers, the ledger, nhập–xuất–tồn, thẻ kho, lãi gộp and the dashboard must agree.
 * Each pair is tested on its own elsewhere; this walk guards the joins between them.
 */
import { createLocalReq, getPayload, type Payload, type PayloadRequest } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { loadOverview } from '@/lib/staff/overview'
import { resolveRange } from '@/lib/staff/period'
import { loadLedger, loadLosses, loadSaleLines } from '@/lib/inventory/reportData'
import { grossProfit, stockCard, stockSummary } from '@/lib/inventory/reports'
import { cancelVoucher, copyVoucher, postVoucher } from '@/lib/inventory/vouchers'
import { vnDay } from '@/lib/inventory/voucherTypes'
import type { Product, User } from '@/payload-types'
import { dayOnly, newProduct, vnDayAgo, type StaffUser } from '../helpers/inventory'

let payload: Payload
let user: StaffUser
let supplier: number
const run = Date.now().toString(36)

const staffReq = (): Promise<PayloadRequest> => createLocalReq({ user: user as User & { collection: 'users' }, context: { skipRevalidate: true } }, payload)

async function voucher(data: Record<string, unknown> & { docDate?: string }) {
  return payload.create({
    collection: 'inventory-vouchers',
    data: { status: 'draft', ...data, docDate: dayOnly(data.docDate ?? vnDayAgo(0)) } as never,
    user,
    overrideAccess: false,
  })
}
async function posted(data: Record<string, unknown> & { docDate?: string }) {
  const v = await voucher(data)
  await postVoucher(await staffReq(), v.id)
  return v
}

const order = (productId: number, qty: number) =>
  payload.create({
    collection: 'orders',
    data: { source: 'store', customerName: 'Khách', payment: 'cod', lines: [{ product: productId, nameSnapshot: 'x', unitPrice: 1_100_000, qty, vatRate: 10 }] } as never,
    overrideAccess: true,
  })
const setStatus = (id: number, status: 'confirmed' | 'shipping' | 'completed' | 'cancelled') =>
  payload.update({ collection: 'orders', id, data: { status }, overrideAccess: true })

describe('kho: one product through every movement, all books agree', () => {
  let p: Product
  const from = vnDayAgo(3)
  const to = vnDayAgo(0)
  let dashBefore: Awaited<ReturnType<typeof loadOverview>>
  /** Tổng quan của tháng này (giờ VN). */
  const dashboard = (now: Date) => loadOverview(payload, resolveRange('month', undefined, undefined, now), now)

  beforeAll(async () => {
    payload = await getPayload({ config })
    await payload.updateGlobal({ slug: 'site-settings', data: { lockedThrough: null }, overrideAccess: true })
    const u = await payload.create({ collection: 'users', data: { email: `flow-${run}@test.local`, password: 'Passw0rd!x', name: 'Flow' } })
    user = { id: u.id, collection: 'users' }
    supplier = (await payload.create({ collection: 'suppliers', data: { name: `NCC flow ${run}` }, overrideAccess: true })).id
    p = await newProduct(payload, { allowPreorder: true, price: 1_100_000, vatRate: 10 })
    dashBefore = await dashboard(new Date())
  })

  /**
   * Checks every book against the product and returns the figures for the caller's own expectations.
   * Profit is for the walk's whole period; the dashboard is compared on this month only (its own window).
   */
  async function books() {
    const prod = await payload.findByID({ collection: 'products', id: p.id, overrideAccess: true, depth: 0 })
    const live = (await payload.find({ collection: 'stock-movements', where: { product: { equals: p.id }, cancelled: { not_equals: true } }, pagination: false, depth: 0, overrideAccess: true })).docs.sort(
      (a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt) || a.id - b.id,
    )
    expect(live.reduce((s, m) => s + m.qtyChange, 0), 'Σ qtyChange = stockQty').toBe(prod.stockQty)
    expect(live.at(-1)?.qtyAfter ?? 0, 'last qtyAfter = stockQty').toBe(prod.stockQty)
    expect(live.at(-1)?.valueAfter ?? 0, 'last valueAfter = stockValue').toBe(prod.stockValue)
    expect(live.reduce((s, m) => s + (m.valueChange ?? 0) + (m.cogsAdjust ?? 0), 0), 'Σ (valueChange + cogsAdjust) = stockValue').toBe(prod.stockValue)

    const { opening, rows, products } = await loadLedger(payload, { from, to })
    const nxt = stockSummary(opening, rows, products).find((r) => r.productId === p.id)
    expect(nxt, 'NXT has the product').toBeDefined()
    expect([nxt!.closeQty, nxt!.closeValue], 'NXT closing = product').toEqual([prod.stockQty, prod.stockValue])
    expect(nxt!.openQty + nxt!.inQty - nxt!.outQty).toBe(nxt!.closeQty)

    const card = await loadLedger(payload, { from, to, productId: p.id })
    const lines = stockCard(card.opening.get(p.id) ?? { qty: 0, value: 0 }, card.rows)
    expect([lines.at(-1)?.balanceQty, lines.at(-1)?.balanceValue], 'thẻ kho closing = product').toEqual([prod.stockQty, prod.stockValue])
    expect(lines.reduce((s, l) => s + l.inValue - l.outValue, 0), 'thẻ kho Σ in − out = NXT in − out').toBe(nxt!.inValue - nxt!.outValue)

    const { lines: sale } = await loadSaleLines(payload, { from, to, productId: p.id })
    const profit = grossProfit(sale, await loadLosses(payload, { from, to, productId: p.id }), 'day')
    // Same rows, other grouping: the totals do not depend on how lãi gộp is grouped.
    expect(grossProfit(sale, { writeOff: 0, stocktakeDiff: 0 }, 'product').total).toEqual({ ...profit.total })

    const now = new Date()
    const month = { from: `${vnDay(now).slice(0, 8)}01`, to: vnDay(now) }
    const monthProfit = grossProfit((await loadSaleLines(payload, { ...month, productId: p.id })).lines, { writeOff: 0, stocktakeDiff: 0 }, 'month').total.profit
    const dash = await dashboard(now)
    expect(dash.grossProfit.value - dashBefore.grossProfit.value, 'dashboard lãi gộp tháng = lãi gộp of this product').toBe(monthProfit)
    expect(dash.inventoryValue - dashBefore.inventoryValue, 'dashboard giá trị tồn = product stockValue').toBe(prod.stockValue)

    return { prod, live, nxt: nxt!, profit }
  }

  it('purchase → preorder sale → backdated purchase → cancel → return → write-off → stocktake → voucher cancel → copy → repost', async () => {
    // 1. NM 2 @ 100.000, three days ago.
    await posted({ type: 'purchase', supplier, docDate: vnDayAgo(3), lines: [{ product: p.id, qty: 2, unitCost: 100_000, vatRate: 10 }] })
    expect((await books()).prod).toMatchObject({ stockQty: 2, stockValue: 200_000, avgCost: 100_000 })

    // 2. An order of 5 sells 3 more than there is (preorder): out at the average, stock −3.
    const o1 = await order(p.id, 5)
    await setStatus(o1.id, 'confirmed')
    expect((await books()).prod).toMatchObject({ stockQty: -3, stockValue: -300_000 })

    // 3. NM 10 @ 130.000 today meets −3: rule 4 puts the 3 units' cost gap (90.000) into cogsAdjust.
    await posted({ type: 'purchase', supplier, lines: [{ product: p.id, qty: 10, unitCost: 130_000, vatRate: 10 }] })
    let b = await books()
    expect(b.prod).toMatchObject({ stockQty: 7, stockValue: 910_000, avgCost: 130_000 })
    expect(b.profit.total).toMatchObject({ revenue: 5_000_000, cogs: 590_000, profit: 4_410_000 })

    // 4. NM 4 @ 115.000 backdated to yesterday lands before the sale: the sale is re-costed, the adjustment goes.
    const nm3 = await posted({ type: 'purchase', supplier, docDate: vnDayAgo(1), lines: [{ product: p.id, qty: 4, unitCost: 115_000, vatRate: 10 }] })
    b = await books()
    expect(b.prod).toMatchObject({ stockQty: 11, stockValue: 1_410_000 })
    expect(b.live.find((m) => m.reason === 'sale')).toMatchObject({ qtyChange: -5, valueChange: -550_000 })
    expect(b.profit.total).toMatchObject({ revenue: 5_000_000, cogs: 550_000 })

    // 5. A second order is confirmed and cancelled: out at the average, back at the same cost.
    const o2 = await order(p.id, 2)
    await setStatus(o2.id, 'confirmed')
    await setStatus(o2.id, 'cancelled')
    b = await books()
    expect(b.prod).toMatchObject({ stockQty: 11, stockValue: 1_410_000 })
    expect(b.profit.total).toMatchObject({ revenue: 5_000_000, cogs: 550_000 })

    // 6. The first order is completed; the customer returns 1 at what the order sold at (110.000).
    await setStatus(o1.id, 'shipping')
    await setStatus(o1.id, 'completed')
    await posted({ type: 'customer_return', order: o1.id, lines: [{ product: p.id, qty: 1 }] })
    b = await books()
    expect(b.prod).toMatchObject({ stockQty: 12, stockValue: 1_520_000 })
    expect(b.profit.total).toMatchObject({ revenue: 4_000_000, cogs: 440_000, profit: 3_560_000 })

    // 7. XH 1 at the average: 1.520.000 / 12 → 126.667.
    await posted({ type: 'write_off', reason: 'Vỡ', lines: [{ product: p.id, qty: 1 }] })
    b = await books()
    expect(b.prod).toMatchObject({ stockQty: 11, stockValue: 1_393_333 })
    expect(b.profit.writeOff).toBe(126_667)

    // 8. KK counts 10: one short at the average, 1.393.333 / 11 → 126.667.
    await posted({ type: 'stocktake', lines: [{ product: p.id, qty: 10 }] })
    b = await books()
    expect(b.prod).toMatchObject({ stockQty: 10, stockValue: 1_266_666 })
    expect(b.profit.stocktakeDiff).toBe(126_667)
    expect(b.profit.afterLosses).toBe(3_560_000 - 126_667 - 126_667)

    // 9. Cancel the backdated purchase: the chain re-runs without it; the count still sets 10.
    await cancelVoucher(await staffReq(), nm3.id, 'Sai giá')
    b = await books()
    expect(b.prod).toMatchObject({ stockQty: 10, stockValue: 1_262_500 })
    expect(b.live.find((m) => m.reason === 'sale' && m.order === o1.id)).toMatchObject({ valueChange: -500_000 })
    // Sale 500.000 + adjustment 90.000 + order 2 out and back 0 − return 100.000.
    expect(b.profit.total).toMatchObject({ revenue: 4_000_000, cogs: 490_000, profit: 3_510_000 })
    expect(b.profit.writeOff).toBe(126_250)
    expect(b.profit.stocktakeDiff).toBe(-378_750)

    // 10. Copy the cancelled purchase: the copy keeps yesterday's date, so posting it puts every number back as at step 8.
    const copy = await copyVoucher(await staffReq(), nm3.id)
    expect((await payload.findByID({ collection: 'inventory-vouchers', id: copy.id, depth: 0, overrideAccess: true })).docDate.slice(0, 10)).toBe(vnDayAgo(1))
    await postVoucher(await staffReq(), copy.id)
    b = await books()
    expect(b.prod).toMatchObject({ stockQty: 10, stockValue: 1_266_666 })
    expect(b.profit.total).toMatchObject({ revenue: 4_000_000, cogs: 440_000, profit: 3_560_000 })
    expect([b.profit.writeOff, b.profit.stocktakeDiff]).toEqual([126_667, 126_667])
    // Nothing was costed at 0 and every sale row still has its order line.
    const sales = await loadSaleLines(payload, { from, to, productId: p.id })
    expect([sales.costMissing.rows, sales.unmatched.rows]).toEqual([0, 0])
    expect((await loadLedger(payload, { from, to, productId: p.id })).costMissingIds.has(p.id)).toBe(false)
  })
})
