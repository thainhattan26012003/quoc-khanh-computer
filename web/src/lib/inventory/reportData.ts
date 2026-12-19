/**
 * Nạp sổ kho cho báo cáo: chỉ dòng chưa hủy (cancelled IS NOT TRUE), thứ tự (occurred_at, id).
 * Tồn đầu mỗi sản phẩm là qtyAfter/valueAfter của dòng cuối trước 00:00 ngày `from` (giờ VN).
 */
import { sql } from '@payloadcms/db-postgres/drizzle'
import type { Payload } from 'payload'

import { dbOf } from './ledger'
import { roundVnd } from './valuation'
import type { InvoiceRow, LedgerRow, Opening, SaleData, SaleLine } from './reports'
import { exVat } from './vat'
import { vnDay } from './voucherTypes'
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
    WHERE m.cancelled IS NOT TRUE AND ${who} AND m.occurred_at < ${fromAt}::timestamptz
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
    WHERE m.cancelled IS NOT TRUE AND ${who}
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

  // Cost missing: some units on hand at the end of the period came in at an unknown cost. Walking a product's live rows,
  // an inflow flagged cost_missing (legacy stock, a product created with stock, an opening at 0) raises the flag; an
  // opening with a price, or stock down to zero or below, clears it. A purchase on top of unpriced units does not:
  // they stay at 0 inside the average. A sale from zero stock is an outflow, so a preorder never raises it (lãi gộp
  // warns about that sale instead).
  const { rows: missing } = await db.execute(sql`
    SELECT product_id FROM (
      SELECT DISTINCT ON (m.product_id) m.product_id,
             (m.qty_after > 0 AND NOT (m.reason = 'opening' AND COALESCE(m.unit_cost, 0) > 0)) AS flagged
      FROM stock_movements m
      WHERE m.cancelled IS NOT TRUE AND ${who} AND m.occurred_at < ${toAt}::timestamptz
        AND (m.qty_after <= 0 OR (m.reason = 'opening' AND COALESCE(m.unit_cost, 0) > 0) OR (m.cost_missing AND m.qty_change > 0))
      ORDER BY m.product_id, m.occurred_at DESC, m.id DESC
    ) last
    WHERE last.flagged`)
  const costMissingIds = new Set(missing.map((r) => num(r.product_id, 'product_id')))

  return { opening, rows, products, costMissingIds }
}

export type PeriodQuery = { from: string; to: string; productId?: number }

const SALE_REASONS = ['sale', 'cancel_restore', 'customer_return'] as const
/** `-0` → `0`. */
const z = (x: number) => x + 0

/**
 * Dòng bán cho báo cáo lãi gộp: dòng sổ chưa hủy `sale`, `cancel_restore`, `customer_return` trong kỳ, nối dòng đơn.
 * Đơn giá = bình quân theo số lượng các dòng đơn của sản phẩm đó trong đơn (đã gồm VAT); doanh thu = exVat(đơn giá × SL, vatRate dòng đơn).
 * Dòng sổ nào có cogsAdjust ≠ 0 thêm một dòng `cogs_adjust` (doanh thu 0, giá vốn −cogsAdjust).
 * Kèm hai cảnh báo: dòng bán tính giá vốn 0 vì chưa có giá vốn, và dòng sổ của đơn không còn dòng đơn cho sản phẩm đó
 * (doanh thu tính 0).
 */
export async function loadSaleLines(payload: Payload, q: PeriodQuery): Promise<SaleData> {
  const db = await dbOf({ payload } as Parameters<typeof dbOf>[0])
  const who = q.productId === undefined ? sql`TRUE` : sql`m.product_id = ${q.productId}`
  const { rows: moves } = await db.execute(sql`
    SELECT m.product_id, p.sku, p.name, c.name AS category, ${isoOf('m.occurred_at')} AS occurred_at, m.reason,
           m.qty_change, m.value_change, m.cogs_adjust, m.order_id, m.cost_missing, o.code AS order_code
    FROM stock_movements m
    JOIN products p ON p.id = m.product_id
    LEFT JOIN categories c ON c.id = p.category_id
    LEFT JOIN orders o ON o.id = m.order_id
    WHERE m.cancelled IS NOT TRUE AND ${who}
      AND m.occurred_at >= ${startOf(q.from)}::timestamptz AND m.occurred_at < ${endOf(q.to)}::timestamptz
      AND (m.reason IN ('sale', 'cancel_restore', 'customer_return') OR COALESCE(m.cogs_adjust, 0) <> 0)
    ORDER BY m.occurred_at, m.id`)

  const orderIds = [...new Set((moves as Row[]).filter((r) => r.order_id != null).map((r) => num(r.order_id, 'order_id')))]
  // Per (order, product): quantity-weighted unit price and the line's VAT rate.
  const price = new Map<string, { gross: number; qty: number; rate: number }>()
  if (orderIds.length) {
    const { rows: ls } = await db.execute(sql`SELECT _parent_id, product_id, unit_price, qty, vat_rate FROM orders_lines WHERE _parent_id IN ${orderIds} ORDER BY _parent_id, _order`)
    for (const l of ls as Row[]) {
      const key = `${num(l._parent_id, '_parent_id')}:${num(l.product_id, 'product_id')}`
      const qty = num(l.qty, 'qty')
      const cur = price.get(key) ?? { gross: 0, qty: 0, rate: l.vat_rate == null ? 0 : num(l.vat_rate, 'vat_rate') }
      cur.gross += num(l.unit_price, 'unit_price') * qty
      cur.qty += qty
      price.set(key, cur)
    }
  }

  const lines: SaleLine[] = []
  const costMissing = { rows: 0, skus: [] as string[] }
  const unmatched = { rows: 0, orders: [] as string[] }
  const note = (list: string[], v: string) => {
    if (!list.includes(v)) list.push(v)
  }
  for (const r of moves as Row[]) {
    const base = {
      occurredAt: String(r.occurred_at),
      productId: num(r.product_id, 'product_id'),
      productName: String(r.name),
      category: r.category == null ? null : String(r.category),
    }
    const reason = String(r.reason)
    if ((SALE_REASONS as readonly string[]).includes(reason)) {
      const qty = z(0 - numOr0(r.qty_change, 'qty_change'))
      const info = r.order_id == null ? undefined : price.get(`${num(r.order_id, 'order_id')}:${base.productId}`)
      const unit = info && info.qty > 0 ? info.gross / info.qty : 0
      const revenue = exVat(unit * Math.abs(qty), info?.rate ?? 0)
      lines.push({ ...base, kind: reason as SaleLine['kind'], qty, revenue: qty < 0 ? z(0 - revenue) : revenue, cogs: z(0 - numOr0(r.value_change, 'value_change')) })
      if (reason === 'sale' && r.cost_missing === true) {
        costMissing.rows += 1
        note(costMissing.skus, String(r.sku))
      }
      if (r.order_id != null && qty !== 0 && !(info && info.qty > 0)) {
        unmatched.rows += 1
        note(unmatched.orders, r.order_code == null ? `#${num(r.order_id, 'order_id')}` : String(r.order_code))
      }
    }
    const adjust = numOr0(r.cogs_adjust, 'cogs_adjust')
    if (adjust !== 0) lines.push({ ...base, kind: 'cogs_adjust', qty: 0, revenue: 0, cogs: z(0 - adjust) })
  }
  return { lines, costMissing, unmatched }
}

/** Xuất hủy và chênh lệch kiểm kê trong kỳ (chỉ dòng chưa hủy): `writeOff` = −Σ giá trị xuất hủy, `stocktakeDiff` = −Σ giá trị kiểm kê (thiếu dương, thừa âm). */
export async function loadLosses(payload: Payload, q: PeriodQuery): Promise<{ writeOff: number; stocktakeDiff: number }> {
  const db = await dbOf({ payload } as Parameters<typeof dbOf>[0])
  const who = q.productId === undefined ? sql`TRUE` : sql`m.product_id = ${q.productId}`
  const { rows } = await db.execute(sql`
    SELECT m.reason, SUM(m.value_change) AS value
    FROM stock_movements m
    WHERE m.cancelled IS NOT TRUE AND ${who} AND m.reason IN ('write_off', 'stocktake')
      AND m.occurred_at >= ${startOf(q.from)}::timestamptz AND m.occurred_at < ${endOf(q.to)}::timestamptz
    GROUP BY m.reason`)
  const of = (reason: string) => {
    const r = (rows as Row[]).find((x) => x.reason === reason)
    return r ? z(0 - numOr0(r.value, 'value')) : 0
  }
  return { writeOff: of('write_off'), stocktakeDiff: of('stocktake') }
}

/**
 * Bảng kê hóa đơn mua vào: phiếu NM và TL đã ghi sổ (không lấy phiếu hủy) có ngày chứng từ (giờ VN) trong kỳ.
 * Mỗi phiếu × thuế suất một hàng; tiền hàng làm tròn từng dòng, VAT làm tròn một lần cho mỗi thuế suất (như hóa đơn và phiếu).
 * TL mang số âm.
 */
export async function purchaseInvoices(payload: Payload, q: { from: string; to: string }): Promise<InvoiceRow[]> {
  const db = await dbOf({ payload } as Parameters<typeof dbOf>[0])
  const day = sql.raw(`to_char(v.doc_date AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD')`)
  const { rows } = await db.execute(sql`
    SELECT v.id, v.code, v.type, v.invoice_symbol, v.invoice_no, ${isoOf('v.invoice_date')} AS invoice_date,
           s.name AS supplier, s.tax_code, l.qty, l.unit_cost, l.vat_rate
    FROM inventory_vouchers v
    JOIN inventory_vouchers_lines l ON l._parent_id = v.id
    LEFT JOIN suppliers s ON s.id = v.supplier_id
    WHERE v.status = 'posted' AND v.type IN ('purchase', 'purchase_return')
      AND ${day} >= ${q.from} AND ${day} <= ${q.to}
    ORDER BY v.doc_date, v.id, l._order`)
  type Acc = { v: Row; type: string; byRate: Map<number, number> }
  const byVoucher = new Map<number, Acc>()
  for (const r of rows as Row[]) {
    const id = num(r.id, 'id')
    const acc = byVoucher.get(id) ?? { v: r, type: String(r.type), byRate: new Map<number, number>() }
    const rate = r.vat_rate == null ? 0 : num(r.vat_rate, 'vat_rate')
    acc.byRate.set(rate, (acc.byRate.get(rate) ?? 0) + roundVnd(num(r.qty, 'qty') * numOr0(r.unit_cost, 'unit_cost')))
    byVoucher.set(id, acc)
  }
  const dmy = (iso: string) => vnDay(iso).split('-').reverse().join('/')
  const out: InvoiceRow[] = []
  for (const { v, type, byRate } of byVoucher.values()) {
    const sign = type === 'purchase_return' ? -1 : 1
    for (const [rate, amount] of [...byRate].sort((a, b) => a[0] - b[0])) {
      out.push({
        docCode: v.code == null ? '' : String(v.code),
        invoiceSymbol: v.invoice_symbol == null ? '' : String(v.invoice_symbol),
        invoiceNo: v.invoice_no == null ? '' : String(v.invoice_no),
        invoiceDate: v.invoice_date == null ? '' : dmy(String(v.invoice_date)),
        supplier: v.supplier == null ? '' : String(v.supplier),
        taxCode: v.tax_code == null ? '' : String(v.tax_code),
        amount: z(sign * amount),
        vatRate: rate,
        vatAmount: z(sign * roundVnd((amount * rate) / 100)),
      })
    }
  }
  return out
}
