import { sql } from '@payloadcms/db-postgres/drizzle'
import type { Payload } from 'payload'

import { dbOf } from '@/lib/inventory/ledger'
import { vnDay, type VoucherStatus, type VoucherType } from '@/lib/inventory/voucherTypes'

/**
 * Một phiếu trong khối "Mua hàng": cùng dạng `VoucherListRow` của `voucherList.ts` (kế hoạch mục 5.2). Khai báo ở đây
 * vì `voucherList.ts` do task Phiếu kho làm song song; khi gộp nhánh có thể thay bằng `VoucherListRow`.
 */
export type SupplierVoucherRow = {
  id: number
  code: string | null
  type: VoucherType
  status: VoucherStatus
  /** Ngày Việt Nam `YYYY-MM-DD`. */
  docDate: string
  party: string | null
  lineCount: number
  total: number | null
  updatedAt: string
}

/** Khối chỉ đọc "Mua hàng" trong form nhà cung cấp. Tiền là tổng cộng gồm VAT của phiếu nhập mua đã ghi sổ. */
export type SupplierSummary = {
  /** Tháng (giờ Việt Nam) của `now`. */
  purchasedMonth: number
  /** Năm (giờ Việt Nam) của `now`. */
  purchasedYear: number
  /** Số phiếu nhập mua đã ghi sổ. */
  voucherCount: number
  /** Ngày chứng từ của phiếu nhập mua đã ghi sổ gần nhất, `YYYY-MM-DD`. */
  lastPurchaseAt: string | null
  /** 10 phiếu gần nhất của nhà cung cấp (nhập mua, trả hàng), đã ghi sổ hoặc đã hủy; không có phiếu nháp. */
  recent: SupplierVoucherRow[]
  /** 5 mã mua nhiều nhất (theo số lượng) trên phiếu nhập mua đã ghi sổ; `amount` là tiền hàng chưa VAT. */
  topProducts: { id: number; sku: string; name: string; qty: number; amount: number }[]
}

const vnDaySql = (column: string) => sql.raw(`to_char(${column} AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD')`)
const isoSql = (column: string) => sql.raw(`to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`)
const numOrNull = (v: unknown) => (v == null ? null : Number(v))

/**
 * Số liệu mua hàng của một nhà cung cấp; null khi không có nhà cung cấp đó.
 * Đọc bằng SQL: chỉ gọi sau khi đã kiểm người dùng đăng nhập.
 */
export async function loadSupplierSummary(payload: Payload, supplierId: number, now: Date): Promise<SupplierSummary | null> {
  const db = await dbOf({ payload })
  const found = await db.execute(sql`SELECT 1 FROM suppliers WHERE id = ${supplierId}`)
  if (found.rows.length === 0) return null

  const today = vnDay(now)
  const monthStart = `${today.slice(0, 7)}-01`
  const yearStart = `${today.slice(0, 4)}-01-01`

  const [totals, recent, top] = await Promise.all([
    db.execute(sql`
      SELECT
        COALESCE(SUM(total) FILTER (WHERE day >= ${monthStart}), 0) AS month,
        COALESCE(SUM(total) FILTER (WHERE day >= ${yearStart}), 0) AS year,
        count(*) AS vouchers,
        max(day) AS last_day
      FROM (
        SELECT total, ${vnDaySql('doc_date')} AS day
        FROM inventory_vouchers
        WHERE supplier_id = ${supplierId} AND type = 'purchase' AND status = 'posted'
      ) v`),
    db.execute(sql`
      SELECT v.id, v.code, v.type, v.status, ${vnDaySql('v.doc_date')} AS day, s.name AS party, v.total,
             ${isoSql('v.updated_at')} AS updated_iso,
             (SELECT count(*) FROM inventory_vouchers_lines l WHERE l._parent_id = v.id) AS line_count
      FROM inventory_vouchers v
      LEFT JOIN suppliers s ON s.id = v.supplier_id
      WHERE v.supplier_id = ${supplierId} AND v.status <> 'draft'
      ORDER BY v.doc_date DESC, v.id DESC
      LIMIT 10`),
    db.execute(sql`
      SELECT l.product_id, p.sku, p.name, SUM(l.qty) AS qty, SUM(round(l.qty * l.unit_cost)) AS amount
      FROM inventory_vouchers v
      JOIN inventory_vouchers_lines l ON l._parent_id = v.id
      JOIN products p ON p.id = l.product_id
      WHERE v.supplier_id = ${supplierId} AND v.type = 'purchase' AND v.status = 'posted'
      GROUP BY l.product_id, p.sku, p.name
      ORDER BY qty DESC, amount DESC, l.product_id
      LIMIT 5`),
  ])

  const t = totals.rows[0] ?? {}
  return {
    purchasedMonth: Number(t.month ?? 0),
    purchasedYear: Number(t.year ?? 0),
    voucherCount: Number(t.vouchers ?? 0),
    lastPurchaseAt: t.last_day == null ? null : String(t.last_day),
    recent: recent.rows.map((r) => ({
      id: Number(r.id),
      code: r.code == null ? null : String(r.code),
      type: String(r.type) as VoucherType,
      status: String(r.status) as VoucherStatus,
      docDate: String(r.day),
      party: r.party == null ? null : String(r.party),
      lineCount: Number(r.line_count ?? 0),
      total: numOrNull(r.total),
      updatedAt: String(r.updated_iso),
    })),
    topProducts: top.rows.map((r) => ({
      id: Number(r.product_id),
      sku: String(r.sku),
      name: String(r.name),
      qty: Number(r.qty ?? 0),
      amount: Number(r.amount ?? 0),
    })),
  }
}
