import { sql } from '@payloadcms/db-postgres/drizzle'
import type { Payload } from 'payload'

import { dbOf } from '@/lib/inventory/ledger'
import { VOUCHER_TYPES } from '@/lib/inventory/voucherTypes'
import type { VoucherMovementRow } from './voucherDoc'

/** Dòng sổ kho: cùng dạng `LedgerListRow` (kế hoạch mục 5.2), như dòng sổ của phiếu trong `voucherDoc.ts`. */
export type ProductStockRow = VoucherMovementRow

/** Khối chỉ đọc "Tồn kho" trong form sản phẩm. */
export type ProductStock = {
  stockQty: number
  avgCost: number
  stockValue: number
  /** Số bán thật trong 30 ngày: bán trừ hoàn kho (hủy đơn) và khách trả, bỏ dòng đã hủy. */
  sold30: number
  /** Số ngày đủ bán theo nhịp 30 ngày: tồn ≤ 0 thì 0, không bán thì null. */
  daysLeft: number | null
  /** 10 dòng sổ kho chưa hủy mới nhất (thời điểm rồi id giảm dần). */
  recent: ProductStockRow[]
}

const SOLD_DAYS = 30
const DAY_MS = 86400_000

/** Nhãn lý do: như danh sách lựa chọn của collection Sổ kho. */
const REASON_LABEL: Record<string, string> = {
  sale: 'Bán hàng',
  cancel_restore: 'Hoàn kho (hủy đơn)',
  manual_adjust: 'Điều chỉnh tay',
  ...Object.fromEntries(Object.values(VOUCHER_TYPES).map((t) => [t.kind, t.label])),
}

/** Số ngày đủ bán: tồn ÷ (bán 30 ngày ÷ 30), làm tròn xuống. Tồn ≤ 0 → 0; không bán → null. */
export function daysOfStock(qty: number, sold30: number): number | null {
  if (qty <= 0) return 0
  if (sold30 <= 0) return null
  return Math.floor((qty * SOLD_DAYS) / sold30)
}

const num = (v: unknown) => Number(v ?? 0)
const numOrNull = (v: unknown) => (v == null ? null : Number(v))
const strOrNull = (v: unknown) => (v == null || v === '' ? null : String(v))
const isoSql = (column: string) => sql.raw(`to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`)

/**
 * Tồn, giá vốn và sổ kho gần đây của một sản phẩm; null khi không có sản phẩm đó.
 * Có giá vốn: chỉ gọi sau khi đã kiểm người dùng đăng nhập.
 */
export async function loadProductStock(payload: Payload, productId: number, now: Date): Promise<ProductStock | null> {
  const db = await dbOf({ payload })
  const since = new Date(now.getTime() - SOLD_DAYS * DAY_MS).toISOString()
  const [product, sold, moves] = await Promise.all([
    db.execute(sql`SELECT stock_qty, avg_cost, stock_value FROM products WHERE id = ${productId}`),
    db.execute(sql`
      SELECT COALESCE(SUM(qty_change), 0) AS net
      FROM stock_movements
      WHERE product_id = ${productId} AND reason IN ('sale', 'cancel_restore', 'customer_return')
        AND cancelled IS NOT TRUE AND occurred_at >= ${since}`),
    db.execute(sql`
      SELECT m.id, ${isoSql('m.occurred_at')} AS occurred_iso, m.product_id, p.sku, p.name, m.reason, m.qty_change,
             m.unit_cost, m.value_change, m.qty_after, m.value_after, m.cancelled, m.note,
             COALESCE(NULLIF(u.name, ''), u.email) AS who,
             m.voucher_id, v.code AS voucher_code, m.order_id, o.code AS order_code
      FROM stock_movements m
      JOIN products p ON p.id = m.product_id
      LEFT JOIN users u ON u.id = m.user_id
      LEFT JOIN inventory_vouchers v ON v.id = m.voucher_id
      LEFT JOIN orders o ON o.id = m.order_id
      WHERE m.product_id = ${productId} AND m.cancelled IS NOT TRUE
      ORDER BY m.occurred_at DESC, m.id DESC
      LIMIT 10`),
  ])
  const p = product.rows[0]
  if (!p) return null

  const stockQty = num(p.stock_qty)
  // Bán ghi số âm, hoàn kho và khách trả ghi số dương: bán thật là số đối của tổng.
  const sold30 = Math.max(0, -num(sold.rows[0]?.net))
  return {
    stockQty,
    avgCost: num(p.avg_cost),
    stockValue: num(p.stock_value),
    sold30,
    daysLeft: daysOfStock(stockQty, sold30),
    recent: moves.rows.map((m) => {
      const voucherId = numOrNull(m.voucher_id)
      const orderId = numOrNull(m.order_id)
      return {
        id: num(m.id),
        occurredAt: String(m.occurred_iso),
        docCode: voucherId !== null ? String(m.voucher_code ?? '') : orderId !== null ? String(m.order_code ?? '') : '',
        docHref: voucherId !== null ? `/admin/kho/phieu/${voucherId}` : orderId !== null ? `/admin/collections/orders/${orderId}` : null,
        productId: num(m.product_id),
        sku: String(m.sku),
        name: String(m.name),
        reason: String(m.reason),
        reasonLabel: REASON_LABEL[String(m.reason)] ?? String(m.reason),
        qtyChange: num(m.qty_change),
        unitCost: numOrNull(m.unit_cost),
        valueChange: numOrNull(m.value_change),
        qtyAfter: numOrNull(m.qty_after),
        valueAfter: numOrNull(m.value_after),
        cancelled: m.cancelled === true,
        user: strOrNull(m.who),
        note: strOrNull(m.note),
      }
    }),
  }
}
