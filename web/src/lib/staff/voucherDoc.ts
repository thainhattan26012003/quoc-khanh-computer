import { sql } from '@payloadcms/db-postgres/drizzle'
import type { Payload } from 'payload'

import { dbOf } from '@/lib/inventory/ledger'
import { VOUCHER_TYPES, vnDay, type VoucherStatus, type VoucherType } from '@/lib/inventory/voucherTypes'

/** Một dòng phiếu kèm SKU, tên và tồn, giá vốn hiện tại của sản phẩm (cột "Tồn", gợi ý trong trình soạn). */
export type VoucherDocLine = {
  productId: number
  sku: string
  name: string
  qty: number | null
  unitCost: number | null
  vatRate: number | null
  note: string | null
  stockQty: number
  avgCost: number
}

/**
 * Dòng sổ kho của phiếu: cùng dạng `LedgerListRow` của `ledgerList.ts` (kế hoạch mục 5.2). Khai báo ở đây vì
 * `ledgerList.ts` do task Sổ kho làm song song; khi gộp nhánh có thể thay bằng `LedgerListRow`.
 */
export type VoucherMovementRow = {
  id: number
  occurredAt: string
  docCode: string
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

export type VoucherDocHistory = { at: string; who: string | null; what: 'created' | 'posted' | 'cancelled'; note?: string }

export type VoucherDoc = {
  id: number
  code: string | null
  type: VoucherType
  status: VoucherStatus
  /** Ngày Việt Nam `YYYY-MM-DD`. */
  docDate: string
  supplier: { id: number; name: string } | null
  invoiceSymbol: string | null
  invoiceNo: string | null
  /** Ngày Việt Nam `YYYY-MM-DD`. */
  invoiceDate: string | null
  sourceVoucher: { id: number; code: string | null } | null
  order: { id: number; code: string } | null
  reason: string | null
  lines: VoucherDocLine[]
  amount: number | null
  vatAmount: number | null
  total: number | null
  /** Theo thời gian: lập phiếu, ghi sổ, hủy (kèm lý do). */
  history: VoucherDocHistory[]
  /** Mới nhất trước (occurredAt rồi id giảm dần), gồm cả dòng đã hủy và dòng đảo của phiếu đã hủy. */
  movements: VoucherMovementRow[]
}

type Row = Record<string, unknown>
type Ref = number | { id: number } | null | undefined

const idOf = (ref: Ref): number | null => (ref == null ? null : typeof ref === 'object' ? ref.id : ref)
const num = (v: unknown) => Number(v)
const numOrNull = (v: unknown) => (v == null ? null : Number(v))
const strOrNull = (v: unknown) => (v == null || v === '' ? null : String(v))
const dayOrNull = (v: unknown) => (v == null || v === '' ? null : vnDay(String(v)))
const isoOf = (column: string) => sql.raw(`to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`)

/** Tên hiển thị của người dùng: tên, không có thì email. */
const whoSql = (alias: string) => sql.raw(`COALESCE(NULLIF(${alias}.name, ''), ${alias}.email)`)

/** Nhãn lý do của dòng sổ kho: dòng của phiếu mang đúng loại phiếu (`VOUCHER_TYPES[type].kind`). */
const REASON_LABEL: Record<string, string> = Object.fromEntries(Object.values(VOUCHER_TYPES).map((t) => [t.kind, t.label]))

/**
 * Một phiếu cho trình soạn và màn hình xem phiếu. null khi không có phiếu đó.
 * Đọc bằng overrideAccess và SQL: chỉ gọi sau khi đã kiểm người dùng đăng nhập.
 */
export async function loadVoucherDoc(payload: Payload, id: number): Promise<VoucherDoc | null> {
  const found = await payload.find({
    collection: 'inventory-vouchers',
    where: { id: { equals: id } },
    limit: 1,
    pagination: false,
    depth: 0,
    overrideAccess: true,
  })
  const v = found.docs[0]
  if (!v) return null

  const db = await dbOf({ payload })
  const productIds = [...new Set((v.lines ?? []).map((l) => idOf(l.product as Ref)).filter((x): x is number => x !== null))]
  const supplierId = idOf(v.supplier as Ref)
  const sourceId = idOf(v.sourceVoucher as Ref)
  const orderId = idOf(v.order as Ref)
  const userIds = [idOf(v.postedBy as Ref), idOf(v.cancelledBy as Ref)].filter((x): x is number => x !== null)

  const [products, refs, created, users, moves] = await Promise.all([
    productIds.length
      ? db.execute(sql`SELECT id, sku, name, stock_qty, avg_cost FROM products WHERE id IN ${productIds}`)
      : Promise.resolve({ rows: [] as Row[] }),
    db.execute(sql`
      SELECT
        (SELECT name FROM suppliers WHERE id = ${supplierId}) AS supplier_name,
        (SELECT code FROM inventory_vouchers WHERE id = ${sourceId}) AS source_code,
        EXISTS (SELECT 1 FROM inventory_vouchers WHERE id = ${sourceId}) AS source_exists,
        (SELECT code FROM orders WHERE id = ${orderId}) AS order_code`),
    // Người lập phiếu: phiếu không lưu trường này, nhật ký sửa đổi ghi lại người tạo.
    db.execute(sql`
      SELECT ${whoSql('u')} AS who
      FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
      WHERE a.collection = 'inventory-vouchers' AND a.doc_id = ${String(id)} AND a.operation = 'create'
      ORDER BY a.id LIMIT 1`),
    userIds.length
      ? db.execute(sql`SELECT u.id, ${whoSql('u')} AS who FROM users u WHERE u.id IN ${userIds}`)
      : Promise.resolve({ rows: [] as Row[] }),
    db.execute(sql`
      SELECT m.id, ${isoOf('m.occurred_at')} AS occurred_iso, m.product_id, p.sku, p.name, m.reason, m.qty_change,
             m.unit_cost, m.value_change, m.qty_after, m.value_after, m.cancelled, m.note, ${whoSql('u')} AS who
      FROM stock_movements m
      JOIN products p ON p.id = m.product_id
      LEFT JOIN users u ON u.id = m.user_id
      WHERE m.voucher_id = ${id}
      ORDER BY m.occurred_at DESC, m.id DESC`),
  ])

  const productOf = new Map(products.rows.map((p) => [num(p.id), p]))
  const ref = refs.rows[0] ?? {}
  const whoOf = new Map(users.rows.map((u) => [num(u.id), strOrNull(u.who)]))
  const userName = (r: Ref) => {
    const uid = idOf(r)
    return uid === null ? null : (whoOf.get(uid) ?? null)
  }

  const lines: VoucherDocLine[] = []
  for (const l of v.lines ?? []) {
    const pid = idOf(l.product as Ref)
    if (pid === null) continue
    const p = productOf.get(pid)
    lines.push({
      productId: pid,
      sku: p ? String(p.sku) : '',
      name: p ? String(p.name) : '',
      qty: l.qty ?? null,
      unitCost: l.unitCost ?? null,
      vatRate: l.vatRate ?? null,
      note: strOrNull(l.note),
      stockQty: p ? num(p.stock_qty ?? 0) : 0,
      avgCost: p ? num(p.avg_cost ?? 0) : 0,
    })
  }

  const history: VoucherDocHistory[] = [{ at: v.createdAt, who: strOrNull(created.rows[0]?.who), what: 'created' }]
  if (v.postedAt) history.push({ at: v.postedAt, who: userName(v.postedBy as Ref), what: 'posted' })
  if (v.cancelledAt) {
    history.push({ at: v.cancelledAt, who: userName(v.cancelledBy as Ref), what: 'cancelled', ...(v.cancelReason ? { note: v.cancelReason } : {}) })
  }

  const href = `/admin/kho/phieu/${id}`
  const movements: VoucherMovementRow[] = moves.rows.map((m) => ({
    id: num(m.id),
    occurredAt: String(m.occurred_iso),
    docCode: v.code ?? '',
    docHref: href,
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
  }))

  return {
    id: v.id,
    code: v.code ?? null,
    type: v.type as VoucherType,
    status: v.status as VoucherStatus,
    docDate: vnDay(v.docDate),
    supplier: supplierId !== null && ref.supplier_name != null ? { id: supplierId, name: String(ref.supplier_name) } : null,
    invoiceSymbol: strOrNull(v.invoiceSymbol),
    invoiceNo: strOrNull(v.invoiceNo),
    invoiceDate: dayOrNull(v.invoiceDate),
    sourceVoucher: sourceId !== null && ref.source_exists === true ? { id: sourceId, code: strOrNull(ref.source_code) } : null,
    order: orderId !== null && ref.order_code != null ? { id: orderId, code: String(ref.order_code) } : null,
    reason: strOrNull(v.reason),
    lines,
    amount: v.amount ?? null,
    vatAmount: v.vatAmount ?? null,
    total: v.total ?? null,
    history,
    movements,
  }
}
