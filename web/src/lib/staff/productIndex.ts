import { sql } from '@payloadcms/db-postgres/drizzle'
import type { Payload } from 'payload'

import { dbOf } from '@/lib/inventory/ledger'

/** Một mã trong danh mục gõ tìm của trình soạn phiếu, bảng lệnh Ctrl+K, ô chọn sản phẩm ở Thẻ kho và Sổ kho. */
export type ProductIndexItem = {
  id: number
  sku: string
  name: string
  stockQty: number
  avgCost: number
  vatRate: number | null
  /** Đơn giá (chưa VAT) của dòng sổ nhập mua gần nhất chưa hủy; chưa nhập lần nào thì null. */
  lastCost: number | null
  price: number | null
}

const numOrNull = (v: unknown) => (v == null ? null : Number(v))

/**
 * Mọi sản phẩm (mọi trạng thái: hàng ẩn vẫn có thể còn tồn), sắp theo SKU. Một câu SQL cho cả danh mục (~1.100 mã):
 * giá nhập gần nhất lấy bằng DISTINCT ON trên chỉ mục (product, occurredAt) của sổ kho.
 * Có giá vốn: chỉ gọi sau khi đã kiểm người dùng đăng nhập.
 */
export async function loadProductIndex(payload: Payload): Promise<ProductIndexItem[]> {
  const db = await dbOf({ payload })
  const { rows } = await db.execute(sql`
    SELECT p.id, p.sku, p.name, p.stock_qty, p.avg_cost, p.vat_rate, p.price, lp.unit_cost AS last_cost
    FROM products p
    LEFT JOIN (
      SELECT DISTINCT ON (m.product_id) m.product_id, m.unit_cost
      FROM stock_movements m
      WHERE m.reason = 'purchase' AND m.cancelled IS NOT TRUE
      ORDER BY m.product_id, m.occurred_at DESC, m.id DESC
    ) lp ON lp.product_id = p.id
    ORDER BY p.sku`)
  return rows.map((r) => ({
    id: Number(r.id),
    sku: String(r.sku),
    name: String(r.name),
    stockQty: Number(r.stock_qty ?? 0),
    avgCost: Number(r.avg_cost ?? 0),
    vatRate: numOrNull(r.vat_rate),
    lastCost: numOrNull(r.last_cost),
    price: numOrNull(r.price),
  }))
}
