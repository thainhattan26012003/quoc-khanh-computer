/** Danh sách phiếu kho (`/admin/kho/phieu`): đọc tham số URL và nạp một trang phiếu kèm số đếm theo trạng thái. */
import { sql, type SQL } from '@payloadcms/db-postgres/drizzle'
import type { Payload } from 'payload'

import { dbOf } from '@/lib/inventory/ledger'
import { PRICED_TYPES, VOUCHER_STATUS_LABEL, VOUCHER_TYPES, type VoucherStatus, type VoucherType } from '@/lib/inventory/voucherTypes'

export type VoucherQuery = {
  status: VoucherStatus | 'all'
  type?: VoucherType
  /** Ngày chứng từ (ngày Việt Nam `YYYY-MM-DD`), tính cả hai đầu. */
  from?: string
  to?: string
  supplierId?: number
  /** Khớp một phần số phiếu hoặc số hóa đơn, không phân biệt hoa thường. */
  q?: string
  page: number
  pageSize: number
}

export type VoucherListRow = {
  id: number
  code: string | null
  type: VoucherType
  status: VoucherStatus
  /** Ngày Việt Nam `YYYY-MM-DD`. */
  docDate: string
  /** Tên nhà cung cấp (NM, TL), mã đơn (KT), lý do cắt 60 ký tự (XH), null (DK, KK). */
  party: string | null
  lineCount: number
  /** Tổng cộng của server; null với loại không có giá (KT, XH, KK) hoặc khi server chưa tính. */
  total: number | null
  updatedAt: string
}

export type VoucherCounts = Record<VoucherStatus | 'all', number>

export const VOUCHER_PAGE_SIZE = 25
const Q_MAX = 60
const PARTY_MAX = 60
const LIST_PATH = '/admin/kho/phieu'

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/** Chuỗi `YYYY-MM-DD` là ngày có thật (không nhận 2026-02-30), năm 1900–9999 (năm 0000 làm `::date` của Postgres lỗi). */
function realDay(v: string | undefined): string | undefined {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number(v.slice(0, 4)) < 1900) return undefined
  const t = Date.parse(`${v}T00:00:00Z`)
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v ? v : undefined
}

const isStatus = (v: string | undefined): v is VoucherStatus => v != null && Object.hasOwn(VOUCHER_STATUS_LABEL, v)
const isType = (v: string | undefined): v is VoucherType => v != null && Object.hasOwn(VOUCHER_TYPES, v)

/** Thuần. Giá trị lạ rơi về mặc định (trạng thái 'all', trang 1) hoặc bị bỏ (loại, ngày, nhà cung cấp, q rỗng). */
export function parseVoucherQuery(sp: Record<string, string | string[] | undefined>): VoucherQuery {
  const status = first(sp.status)
  const type = first(sp.type)
  const supplier = first(sp.supplier)
  const page = first(sp.page)
  // Ký tự điều khiển (NUL làm ILIKE lỗi mã hóa UTF8) bị bỏ trước khi cắt khoảng trắng.
  const q = first(sp.q)?.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, Q_MAX)
  return {
    status: isStatus(status) ? status : 'all',
    type: isType(type) ? type : undefined,
    from: realDay(first(sp.from)),
    to: realDay(first(sp.to)),
    supplierId: supplier && /^\d{1,9}$/.test(supplier) ? Number(supplier) : undefined,
    q: q || undefined,
    page: page && /^\d{1,6}$/.test(page) && Number(page) >= 1 ? Number(page) : 1,
    pageSize: VOUCHER_PAGE_SIZE,
  }
}

/** Đường dẫn danh sách với bộ lọc `q` đã ghi đè bởi `over`. Chỉ ghi tham số khác mặc định. */
export function voucherListHref(q: VoucherQuery, over: Partial<VoucherQuery> = {}): string {
  const v = { ...q, ...over }
  const sp = new URLSearchParams()
  if (v.status !== 'all') sp.set('status', v.status)
  if (v.type) sp.set('type', v.type)
  if (v.from) sp.set('from', v.from)
  if (v.to) sp.set('to', v.to)
  if (v.supplierId != null) sp.set('supplier', String(v.supplierId))
  if (v.q) sp.set('q', v.q)
  if (v.page > 1) sp.set('page', String(v.page))
  return sp.size ? `${LIST_PATH}?${sp}` : LIST_PATH
}

/** Số bộ lọc đang bật (trạng thái là tab, không tính): số trong "Xóa lọc (n)". */
export function activeFilterCount(q: VoucherQuery): number {
  return [q.type, q.from, q.to, q.supplierId, q.q].filter((v) => v != null).length
}

/** Lần đầu dùng: không lọc gì và chưa có phiếu nào. Màn hình hiện "Chưa có phiếu nào" + nút nhập tồn đầu kỳ. */
export function isFirstUse(q: VoucherQuery, counts: VoucherCounts): boolean {
  return activeFilterCount(q) === 0 && counts.all === 0
}

const VN_DAY = sql.raw(`(v.doc_date AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`)
const likeOf = (s: string) => `%${s.replace(/[\\%_]/g, (c) => `\\${c}`)}%`

/** Mọi điều kiện lọc trừ trạng thái (số đếm trên các tab tính theo những điều kiện này). */
function filtersOf(q: VoucherQuery): SQL {
  const parts: SQL[] = [sql`TRUE`]
  if (q.type) parts.push(sql`v.type = ${q.type}`)
  if (q.from) parts.push(sql`${VN_DAY} >= ${q.from}::date`)
  if (q.to) parts.push(sql`${VN_DAY} <= ${q.to}::date`)
  if (q.supplierId != null) parts.push(sql`v.supplier_id = ${q.supplierId}`)
  if (q.q) {
    const like = likeOf(q.q)
    parts.push(sql`(v.code ILIKE ${like} OR v.invoice_no ILIKE ${like})`)
  }
  return sql.join(parts, sql` AND `)
}

function partyOf(type: VoucherType, r: Record<string, unknown>): string | null {
  if (type === 'purchase' || type === 'purchase_return') return r.supplier_name == null ? null : String(r.supplier_name)
  if (type === 'customer_return') return r.order_code == null ? null : String(r.order_code)
  if (type === 'write_off') {
    const reason = r.reason == null ? '' : String(r.reason).replace(/\s+/g, ' ').trim()
    if (!reason) return null
    return reason.length > PARTY_MAX ? `${reason.slice(0, PARTY_MAX - 1).trimEnd()}…` : reason
  }
  return null
}

/** Chỉ gọi sau khi đã kiểm người dùng đăng nhập: đọc bằng SQL, không qua quyền của Payload. */
export async function loadVoucherList(payload: Payload, q: VoucherQuery): Promise<{ rows: VoucherListRow[]; total: number; counts: VoucherCounts }> {
  const db = await dbOf({ payload })
  const where = filtersOf(q)
  const statusCond = q.status === 'all' ? sql`TRUE` : sql`v.status = ${q.status}`
  const limit = Math.max(1, q.pageSize)
  const offset = (Math.max(1, q.page) - 1) * limit

  const [countRes, pageRes] = await Promise.all([
    db.execute(sql`SELECT v.status, count(*) AS n FROM inventory_vouchers v WHERE ${where} GROUP BY v.status`),
    db.execute(sql`
      SELECT v.id, v.code, v.type, v.status, v.reason, v.total,
             to_char(v.doc_date AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS doc_day,
             to_char(v.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS updated_at,
             s.name AS supplier_name, o.code AS order_code,
             (SELECT count(*) FROM inventory_vouchers_lines l WHERE l._parent_id = v.id) AS line_count
      FROM inventory_vouchers v
      LEFT JOIN suppliers s ON s.id = v.supplier_id
      LEFT JOIN orders o ON o.id = v.order_id
      WHERE ${where} AND ${statusCond}
      ORDER BY v.doc_date DESC, v.id DESC
      LIMIT ${limit} OFFSET ${offset}`),
  ])

  const counts: VoucherCounts = { all: 0, draft: 0, posted: 0, cancelled: 0 }
  for (const r of countRes.rows) {
    const status = String(r.status)
    const n = Number(r.n ?? 0)
    if (isStatus(status)) counts[status] = n
    counts.all += n
  }

  const rows: VoucherListRow[] = pageRes.rows.map((r) => {
    const type = String(r.type) as VoucherType
    return {
      id: Number(r.id),
      code: r.code == null || r.code === '' ? null : String(r.code),
      type,
      status: String(r.status) as VoucherStatus,
      docDate: String(r.doc_day),
      party: partyOf(type, r),
      lineCount: Number(r.line_count ?? 0),
      total: PRICED_TYPES.includes(type) && r.total != null ? Number(r.total) : null,
      updatedAt: String(r.updated_at),
    }
  })

  return { rows, total: q.status === 'all' ? counts.all : counts[q.status], counts }
}
