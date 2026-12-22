import { sql } from '@payloadcms/db-postgres/drizzle'
import type { Payload } from 'payload'

import { dbOf } from '@/lib/inventory/ledger'

import { DEFAULT_LOW_STOCK } from './stockList'

/** Việc tồn đọng: huy hiệu ở menu trái và khối "Việc hôm nay" ở Tổng quan. */
export type Todo = {
  newOrders: number
  draftVouchers: number
  /** 0 < tồn ≤ ngưỡng sắp hết của mã (mặc định 3). */
  lowStock: number
  outOfStock: number
  negativeStock: number
  /** Có tồn (> 0) mà giá vốn bình quân 0: báo cáo lãi gộp sẽ thiếu giá vốn. */
  costMissing: number
  /** Đơn 7 ngày qua chưa báo được qua Zalo (như Tổng quan cũ). */
  notifyFailed: number
  /** Hội thoại Hộp thư đang chờ người trả lời. */
  inboxWaiting: number
}

const WEEK_MS = 7 * 86400_000

const count = (v: unknown) => Number(v ?? 0)

/** Chỉ gọi sau khi đã kiểm người dùng đăng nhập: đọc bằng overrideAccess và SQL. */
export async function loadTodo(payload: Payload, now: Date): Promise<Todo> {
  const db = await dbOf({ payload })
  const weekAgo = new Date(now.getTime() - WEEK_MS).toISOString()
  const [newOrders, draftVouchers, notifyFailed, inboxWaiting, stock] = await Promise.all([
    payload.count({
      collection: 'orders',
      where: { status: { equals: 'new' } },
      overrideAccess: true,
    }),
    payload.count({
      collection: 'inventory-vouchers',
      where: { status: { equals: 'draft' } },
      overrideAccess: true,
    }),
    payload.count({
      collection: 'orders',
      where: {
        and: [
          { createdAt: { greater_than_equal: weekAgo } },
          { notifyStatus: { in: ['failed', 'email_only'] } },
        ],
      },
      overrideAccess: true,
    }),
    payload.count({
      collection: 'conversations',
      where: { status: { equals: 'waiting' } },
      overrideAccess: true,
    }),
    // So tồn với ngưỡng của từng mã (hai cột) nên where của Payload không viết được: một câu SQL đếm cả bốn.
    db.execute(sql`
      SELECT
        count(*) FILTER (WHERE stock_qty > 0 AND stock_qty <= COALESCE(low_stock_threshold, ${DEFAULT_LOW_STOCK})) AS low,
        count(*) FILTER (WHERE stock_qty = 0) AS out,
        count(*) FILTER (WHERE stock_qty < 0) AS negative,
        count(*) FILTER (WHERE stock_qty > 0 AND COALESCE(avg_cost, 0) = 0) AS cost_missing
      FROM products`),
  ])
  const row = stock.rows[0] ?? {}
  return {
    newOrders: newOrders.totalDocs,
    draftVouchers: draftVouchers.totalDocs,
    lowStock: count(row.low),
    outOfStock: count(row.out),
    negativeStock: count(row.negative),
    costMissing: count(row.cost_missing),
    notifyFailed: notifyFailed.totalDocs,
    inboxWaiting: inboxWaiting.totalDocs,
  }
}
