/**
 * Nạp sổ kho cho báo cáo: chỉ dòng chưa hủy (cancelled = false), thứ tự (occurred_at, id).
 * Tồn đầu mỗi sản phẩm là qtyAfter/valueAfter của dòng cuối trước 00:00 ngày `from` (giờ VN).
 */
import { sql } from '@payloadcms/db-postgres/drizzle'
import type { Payload } from 'payload'

import { dbOf } from './ledger'
import type { LedgerRow, Opening } from './reports'
import type { MovementKind } from './valuation'

export type LedgerQuery = { from: string; to: string; productId?: number }
export type LedgerData = {
  opening: Opening
  rows: LedgerRow[]
  products: { id: number; sku: string; name: string }[]
  costMissingIds: Set<number>
}

type Row = Record<string, unknown>

const MISSING_CODE = 'Đối chiếu'

function num(v: unknown, what: string): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : Number.NaN
  if (!Number.isFinite(n)) throw new Error(`Báo cáo kho: ${what} không phải số (${String(v)})`)
  return n
}
const numOr0 = (v: unknown, what: string) => (v == null ? 0 : num(v, what))

/** 00:00 giờ Việt Nam của một ngày `YYYY-MM-DD`, dạng ISO UTC. */
const startOf = (day: string) => new Date(`${day}T00:00:00.000+07:00`).toISOString()
/** 00:00 giờ Việt Nam của ngày sau `day`: mốc loại trừ cuối kỳ. */
const endOf = (day: string) => new Date(Date.parse(startOf(day)) + 86400_000).toISOString()

const isoOf = (column: string) => sql.raw(`to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`)

export async function loadLedger(payload: Payload, q: LedgerQuery): Promise<LedgerData> {
  const db = await dbOf({ payload } as Parameters<typeof dbOf>[0])
  const fromAt = startOf(q.from)
  const toAt = endOf(q.to)
  const who = q.productId === undefined ? sql`TRUE` : sql`m.product_id = ${q.productId}`

  const { rows: openRows } = await db.execute(sql`
    SELECT DISTINCT ON (m.product_id) m.product_id, m.qty_after, m.value_after
    FROM stock_movements m
    WHERE m.cancelled = false AND ${who} AND m.occurred_at < ${fromAt}::timestamptz
    ORDER BY m.product_id, m.occurred_at DESC, m.id DESC`)
  const opening: Opening = new Map()
  for (const r of openRows) opening.set(num(r.product_id, 'product_id'), { qty: numOr0(r.qty_after, 'qty_after'), value: numOr0(r.value_after, 'value_after') })

  const { rows: moves } = await db.execute(sql`
    SELECT m.id, m.product_id, p.sku, p.name, c.name AS category, ${isoOf('m.occurred_at')} AS occurred_at, m.reason,
           m.qty_change, m.value_change, m.cogs_adjust, m.qty_after, m.value_after, m.unit_cost, m.note, m.order_id,
           v.code AS voucher_code, o.code AS order_code, m.cost_missing
    FROM stock_movements m
    JOIN products p ON p.id = m.product_id
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN inventory_vouchers v ON v.id = m.voucher_id
    LEFT JOIN orders o ON o.id = m.order_id
    WHERE m.cancelled = false AND ${who}
      AND m.occurred_at >= ${fromAt}::timestamptz AND m.occurred_at < ${toAt}::timestamptz
    ORDER BY m.occurred_at, m.id`)
  const rows: LedgerRow[] = (moves as Row[]).map((r) => ({
    productId: num(r.product_id, 'product_id'),
    sku: String(r.sku),
    name: String(r.name),
    category: r.category == null ? null : String(r.category),
    occurredAt: String(r.occurred_at),
    kind: String(r.reason) as MovementKind,
    qtyChange: numOr0(r.qty_change, 'qty_change'),
    valueChange: numOr0(r.value_change, 'value_change'),
    cogsAdjust: numOr0(r.cogs_adjust, 'cogs_adjust'),
    qtyAfter: numOr0(r.qty_after, 'qty_after'),
    valueAfter: numOr0(r.value_after, 'value_after'),
    unitCost: numOr0(r.unit_cost, 'unit_cost'),
    docCode: r.voucher_code != null ? String(r.voucher_code) : r.order_code != null ? String(r.order_code) : MISSING_CODE,
    note: r.note == null ? null : String(r.note),
    orderId: r.order_id == null ? null : num(r.order_id, 'order_id'),
  }))

  // Products in the report: any with an opening balance or a row in the period (and the asked one).
  const ids = new Set<number>([...opening.keys(), ...rows.map((r) => r.productId)])
  if (q.productId !== undefined) ids.add(q.productId)
  const list = [...ids]
  const products: LedgerData['products'] = []
  if (list.length) {
    const { rows: ps } = await db.execute(sql`SELECT id, sku, name FROM products WHERE id IN ${list} ORDER BY sku`)
    for (const p of ps) products.push({ id: num(p.id, 'id'), sku: String(p.sku), name: String(p.name) })
  }

  // Cost missing: the product's last live row up to the end of the period lacks a cost (flagged, or stock with no value).
  // An older flagged row does not count: a later purchase settles it through cogsAdjust and leaves the old flag set.
  const { rows: missing } = await db.execute(sql`
    SELECT product_id FROM (
      SELECT DISTINCT ON (m.product_id) m.product_id, m.cost_missing, m.qty_after, m.value_after
      FROM stock_movements m
      WHERE m.cancelled = false AND ${who} AND m.occurred_at < ${toAt}::timestamptz
      ORDER BY m.product_id, m.occurred_at DESC, m.id DESC
    ) last
    WHERE last.cost_missing = true OR (last.qty_after <> 0 AND last.value_after = 0)`)
  const costMissingIds = new Set(missing.map((r) => num(r.product_id, 'product_id')))

  return { opening, rows, products, costMissingIds }
}
