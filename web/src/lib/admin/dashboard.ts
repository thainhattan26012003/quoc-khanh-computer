import type { Payload } from 'payload'

import { loadSaleLines } from '@/lib/inventory/reportData'
import { grossProfit } from '@/lib/inventory/reports'
import { vnDay } from '@/lib/inventory/voucherTypes'

export type DashboardData = {
  newOrders: number
  notifyFailed: number
  revenueToday: number
  revenueMonth: number
  /** Tổng giá trị tồn kho (tổng `stockValue` các sản phẩm). */
  inventoryValue: number
  /** Lãi gộp từ đầu tháng (giờ VN) đến nay: doanh thu chưa VAT − giá vốn. */
  grossProfitMonth: number
  /** Dòng bán trong tháng tính giá vốn 0 vì chưa có giá vốn: lãi gộp tháng này cao hơn thực tế. */
  grossProfitCostMissing: number
  lowStock: { id: number | string; name: string; stockQty: number }[]
  topSellers: { id: number | string; name: string; qty: number }[]
}

const VN_OFFSET_MS = 7 * 3600_000 // Asia/Ho_Chi_Minh has no DST
const COUNTED = ['confirmed', 'shipping', 'completed']

/** Start of the Vietnam day / month containing `now`, as a UTC Date. */
export function vnBoundaries(now: Date): { dayStart: Date; monthStart: Date } {
  const vn = new Date(now.getTime() + VN_OFFSET_MS)
  const y = vn.getUTCFullYear()
  const m = vn.getUTCMonth()
  return {
    dayStart: new Date(Date.UTC(y, m, vn.getUTCDate()) - VN_OFFSET_MS),
    monthStart: new Date(Date.UTC(y, m, 1) - VN_OFFSET_MS),
  }
}

/**
 * Aggregates for the admin dashboard. Uses the Local API with overrideAccess: true because it only
 * runs inside the admin panel (beforeDashboard is rendered for authenticated staff), never for visitors.
 */
export async function getDashboardData(payload: Payload, now: Date): Promise<DashboardData> {
  const { dayStart, monthStart } = vnBoundaries(now)
  const weekAgo = new Date(now.getTime() - 7 * 86400_000)

  const [newOrders, notifyFailed, monthOrders, stock, saleLines] = await Promise.all([
    payload.count({ collection: 'orders', where: { status: { equals: 'new' } }, overrideAccess: true }),
    payload.count({
      collection: 'orders',
      where: { and: [{ createdAt: { greater_than_equal: weekAgo.toISOString() } }, { notifyStatus: { in: ['failed', 'email_only'] } }] },
      overrideAccess: true,
    }),
    payload.find({
      collection: 'orders',
      where: {
        and: [
          { status: { in: COUNTED } },
          { confirmedAt: { greater_than_equal: monthStart.toISOString() } },
          { confirmedAt: { less_than_equal: now.toISOString() } },
        ],
      },
      pagination: false,
      depth: 0,
      overrideAccess: true,
    }),
    // stockQty <= lowStockThreshold compares two columns, which where clauses cannot express: filter in JS.
    payload.find({ collection: 'products', pagination: false, depth: 0, overrideAccess: true, select: { name: true, stockQty: true, lowStockThreshold: true, stockValue: true } }),
    loadSaleLines(payload, { from: vnDay(monthStart), to: vnDay(now) }),
  ])

  let revenueToday = 0
  let revenueMonth = 0
  const sold = new Map<string, { id: number | string; name: string; qty: number }>()
  for (const o of monthOrders.docs) {
    const total = o.total ?? 0
    revenueMonth += total
    if (o.confirmedAt && new Date(o.confirmedAt) >= dayStart) revenueToday += total
    for (const line of o.lines ?? []) {
      if (line.product == null) continue // product was deleted; the line has no id to group by
      const id = typeof line.product === 'object' ? line.product.id : line.product
      const row = sold.get(String(id)) ?? { id, name: line.nameSnapshot, qty: 0 }
      row.qty += line.qty
      sold.set(String(id), row)
    }
  }

  const lowStock = stock.docs
    .filter((p) => (p.stockQty ?? 0) <= (p.lowStockThreshold ?? 3))
    .map((p) => ({ id: p.id, name: p.name, stockQty: p.stockQty ?? 0 }))
    .sort((a, b) => a.stockQty - b.stockQty)
    .slice(0, 10)

  const topSellers = [...sold.values()].sort((a, b) => b.qty - a.qty).slice(0, 10)

  return {
    newOrders: newOrders.totalDocs,
    notifyFailed: notifyFailed.totalDocs,
    revenueToday,
    revenueMonth,
    inventoryValue: stock.docs.reduce((sum, p) => sum + (p.stockValue ?? 0), 0),
    grossProfitMonth: grossProfit(saleLines.lines, { writeOff: 0, stocktakeDiff: 0 }, 'month').total.profit,
    grossProfitCostMissing: saleLines.costMissing.rows,
    lowStock,
    topSellers,
  }
}
