/** Sổ kho (`/admin/kho/so-kho`): danh sách dòng sổ kho theo kỳ, chỉ đọc, và bộ đọc tham số URL của màn hình đó. */
import { sql, type SQL } from '@payloadcms/db-postgres/drizzle'
import type { Payload } from 'payload'

import { dbOf } from '@/lib/inventory/ledger'
import { MOVEMENT_LABEL } from '@/lib/inventory/reports'
import type { MovementKind } from '@/lib/inventory/valuation'
import { vnDay } from '@/lib/inventory/voucherTypes'
import { resolveRange, type ResolvedRange } from './period'

export type LedgerListQuery = {
  /** Ngày Việt Nam `YYYY-MM-DD`, tính cả hai đầu. */
  from: string
  to: string
  productId?: number
  reason?: string
  /** Khớp một phần số phiếu hoặc mã đơn, không phân biệt hoa thường. */
  code?: string
  showCancelled: boolean
  page: number
  pageSize: number
}

export type LedgerListRow = {
  id: number
  occurredAt: string
  /** Số phiếu, mã đơn; dòng không có chứng từ (điều chỉnh tay cũ) là chuỗi rỗng. */
  docCode: string
  /** Phiếu → `/admin/kho/phieu/:id`, đơn → `/admin/collections/orders/:id`, không có chứng từ → null. */
  docHref: string | null
  productId: number
  sku: string
  name: string
  reason: string
  reasonLabel: string
  qtyChange: number
  unitCost: number | null
  valueChange: number | null
  qtyAfter: number | null
  valueAfter: number | null
  cancelled: boolean
  user: string | null
  note: string | null
}

/** Lý do của dòng sổ kho theo thứ tự trong ô "Lý do" (thứ tự của trường `reason` trong collection `stock-movements`). */
const REASON_ORDER: MovementKind[] = ['sale', 'cancel_restore', 'manual_adjust', 'opening', 'purchase', 'purchase_return', 'customer_return', 'write_off', 'stocktake']

/** Lý do → nhãn, lấy từ `MOVEMENT_LABEL` của báo cáo (một nguồn nhãn cho cả báo cáo, thẻ kho và Sổ kho). */
export const LEDGER_REASONS: Record<string, string> = Object.fromEntries(REASON_ORDER.map((k) => [k, MOVEMENT_LABEL[k]]))

export const LEDGER_PAGE_SIZE = 50
/** File Excel của Sổ kho dài nhất; quá thì 413 và màn hình khóa nút "Tải Excel". */
export const LEDGER_EXPORT_LIMIT = 20_000

type Params = Record<string, string | string[] | undefined>
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/**
 * Chữ từ URL: bỏ ký tự điều khiển (NUL làm Postgres báo "invalid byte sequence" → 500) và khoảng trắng hai đầu.
 * Không phải chuỗi thì rỗng.
 */
export function cleanText(v: unknown): string {
  return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').trim() : ''
}

/**
 * Ngày `YYYY-MM-DD` có thật, năm 1900–9999. Năm 0000 qua được Date của JS nhưng `::timestamptz` của Postgres
 * từ chối (500), nên chặn ở đây.
 */
function isUsableDay(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number(v.slice(0, 4)) < 1900) return false
  const t = Date.parse(`${v}T00:00:00Z`)
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v
}

const ID = /^\d{1,9}$/

/** Bộ lọc ngoài kỳ của màn hình Sổ kho. Giá trị lạ bị bỏ (không bao giờ lỗi). */
export function parseLedgerFilters(sp: Params): { productId?: number; reason?: string; code?: string; showCancelled: boolean; page: number } {
  const out: ReturnType<typeof parseLedgerFilters> = { showCancelled: first(sp.cancelled) === '1', page: 1 }
  const product = first(sp.product)
  if (product && ID.test(product)) out.productId = Number(product)
  const reason = first(sp.reason)
  if (reason && Object.hasOwn(LEDGER_REASONS, reason)) out.reason = reason
  const code = cleanText(first(sp.code)).slice(0, 60).trim()
  if (code) out.code = code
  const page = first(sp.page)
  if (page && /^\d{1,6}$/.test(page) && Number(page) > 0) out.page = Number(page)
  return out
}

/** Kỳ xem của màn hình (`?range=&from=&to=`, như `resolveRange`), thêm điều kiện năm 1900–9999 cho kỳ tùy chọn. */
export function ledgerRange(sp: Params, now: Date): ResolvedRange {
  const r = resolveRange(first(sp.range), first(sp.from), first(sp.to), now)
  if (r.key === 'custom' && !(isUsableDay(r.from) && isUsableDay(r.to))) return { ...resolveRange(undefined, undefined, undefined, now), fellBack: true }
  return r
}

/**
 * Tham số của `GET /api/staff/export/so-kho?from=&to=&product=&reason=&code=&cancelled=`: một truy vấn không phân
 * trang (`pageSize` = `limit`), hoặc lỗi (400) khi ngày sai, `from > to` hay id sản phẩm sai dạng. Thiếu ngày thì
 * từ đầu tháng này đến hôm nay (giờ Việt Nam).
 */
export function parseLedgerExport(sp: Params, now: Date, limit: number): LedgerListQuery | { error: string } {
  const today = vnDay(now)
  const from = first(sp.from) || `${today.slice(0, 8)}01`
  const to = first(sp.to) || today
  if (!isUsableDay(from) || !isUsableDay(to)) return { error: 'Ngày phải có dạng YYYY-MM-DD, năm từ 1900' }
  if (from > to) return { error: 'Từ ngày phải trước hoặc bằng đến ngày' }
  const product = first(sp.product)
  if (product && !ID.test(product)) return { error: 'Mã sản phẩm không hợp lệ' }
  return { from, to, ...parseLedgerFilters(sp), page: 1, pageSize: limit }
}

/** 00:00 giờ Việt Nam của một ngày, dạng ISO UTC; `endOf` là 00:00 của ngày sau (mốc loại trừ). */
const startOf = (day: string) => new Date(`${day}T00:00:00.000+07:00`).toISOString()
const endOf = (day: string) => new Date(Date.parse(startOf(day)) + 86400_000).toISOString()
const isoOf = (column: string) => sql.raw(`to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`)
const numOrNull = (v: unknown) => (v == null ? null : Number(v))
const strOrNull = (v: unknown) => (v == null || v === '' ? null : String(v))
/** Chữ người dùng gõ thành mẫu ILIKE "chứa": `%`, `_`, `\` được hiểu là chữ thường. */
const containsPattern = (s: string) => `%${s.replace(/[\\%_]/g, '\\$&')}%`

/**
 * Dòng sổ kho trong kỳ, mới nhất trước (thời điểm rồi id giảm dần). Mặc định bỏ dòng đã hủy; `showCancelled` thêm
 * dòng gốc và dòng đảo của phiếu đã hủy. Trang ngoài khoảng trả trang cuối. Có giá vốn: chỉ gọi sau khi đã kiểm
 * người dùng đăng nhập.
 */
export async function loadLedgerList(payload: Payload, q: LedgerListQuery): Promise<{ rows: LedgerListRow[]; total: number }> {
  const db = await dbOf({ payload })
  const conds: SQL[] = [sql`m.occurred_at >= ${startOf(q.from)}::timestamptz`, sql`m.occurred_at < ${endOf(q.to)}::timestamptz`]
  if (!q.showCancelled) conds.push(sql`m.cancelled IS NOT TRUE`)
  if (q.productId !== undefined) conds.push(sql`m.product_id = ${q.productId}`)
  if (q.reason) conds.push(sql`m.reason = ${q.reason}`)
  if (q.code) {
    const pat = containsPattern(q.code)
    conds.push(sql`(v.code ILIKE ${pat} ESCAPE '\\' OR o.code ILIKE ${pat} ESCAPE '\\')`)
  }
  const where = sql.join(conds, sql` AND `)
  const from = sql`
    FROM stock_movements m
    JOIN products p ON p.id = m.product_id
    LEFT JOIN inventory_vouchers v ON v.id = m.voucher_id
    LEFT JOIN orders o ON o.id = m.order_id
    LEFT JOIN users u ON u.id = m.user_id`

  const counted = await db.execute(sql`SELECT count(*)::int AS n ${from} WHERE ${where}`)
  const total = Number(counted.rows[0]?.n ?? 0)
  if (total === 0) return { rows: [], total }
  const pageSize = Math.max(1, Math.floor(q.pageSize))
  const page = Math.min(Math.max(1, Math.floor(q.page)), Math.ceil(total / pageSize))

  const { rows } = await db.execute(sql`
    SELECT m.id, ${isoOf('m.occurred_at')} AS occurred_iso, m.product_id, p.sku, p.name, m.reason, m.qty_change,
           m.unit_cost, m.value_change, m.qty_after, m.value_after, m.cancelled, m.note,
           COALESCE(NULLIF(u.name, ''), u.email) AS who, m.voucher_id, v.code AS voucher_code, m.order_id, o.code AS order_code
    ${from}
    WHERE ${where}
    ORDER BY m.occurred_at DESC, m.id DESC
    LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`)

  return {
    total,
    rows: rows.map((r) => {
      const voucherId = numOrNull(r.voucher_id)
      const orderId = numOrNull(r.order_id)
      const reason = String(r.reason)
      return {
        id: Number(r.id),
        occurredAt: String(r.occurred_iso),
        docCode: voucherId !== null ? String(r.voucher_code ?? '') : orderId !== null ? String(r.order_code ?? '') : '',
        docHref: voucherId !== null ? `/admin/kho/phieu/${voucherId}` : orderId !== null ? `/admin/collections/orders/${orderId}` : null,
        productId: Number(r.product_id),
        sku: String(r.sku),
        name: String(r.name),
        reason,
        reasonLabel: LEDGER_REASONS[reason] ?? reason,
        qtyChange: Number(r.qty_change),
        unitCost: numOrNull(r.unit_cost),
        valueChange: numOrNull(r.value_change),
        qtyAfter: numOrNull(r.qty_after),
        valueAfter: numOrNull(r.value_after),
        cancelled: r.cancelled === true,
        user: strOrNull(r.who),
        note: strOrNull(r.note),
      }
    }),
  }
}
