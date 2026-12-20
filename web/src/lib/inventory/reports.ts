/**
 * Báo cáo kho thuần: nhập–xuất–tồn và thẻ kho dựng từ dòng sổ kho (chỉ dòng chưa hủy).
 * Không đọc DB; reportData.ts nạp dữ liệu. Tiền là số nguyên đồng, unitCost hiển thị tối đa 2 số lẻ.
 */
import { VOUCHER_TYPES, vnDay } from './voucherTypes'
import type { MovementKind } from './valuation'

export type LedgerRow = {
  productId: number
  sku: string
  name: string
  category: string | null
  occurredAt: string
  kind: MovementKind
  qtyChange: number
  valueChange: number
  cogsAdjust: number
  qtyAfter: number
  valueAfter: number
  unitCost: number
  docCode: string
  note: string | null
  orderId: number | null
}

export type Opening = Map<number, { qty: number; value: number }>

export type StockSummaryRow = {
  productId: number
  sku: string
  name: string
  openQty: number
  openValue: number
  inQty: number
  inValue: number
  outQty: number
  outValue: number
  closeQty: number
  closeValue: number
}

export type StockCardLine = {
  /** dd/mm/yyyy, giờ Việt Nam. */
  date: string
  docCode: string
  description: string
  inQty: number
  outQty: number
  unitCost: number
  inValue: number
  outValue: number
  balanceQty: number
  balanceValue: number
}

export const MOVEMENT_LABEL: Record<MovementKind, string> = {
  opening: VOUCHER_TYPES.opening.label,
  purchase: VOUCHER_TYPES.purchase.label,
  purchase_return: VOUCHER_TYPES.purchase_return.label,
  customer_return: VOUCHER_TYPES.customer_return.label,
  write_off: VOUCHER_TYPES.write_off.label,
  stocktake: VOUCHER_TYPES.stocktake.label,
  sale: 'Bán hàng',
  cancel_restore: 'Hoàn kho (hủy đơn)',
  manual_adjust: 'Điều chỉnh tay',
}

export const COGS_ADJUST_LABEL = 'Điều chỉnh giá vốn tồn âm'

/** `-0` → `0`. */
const z = (x: number) => x + 0

/** Giá vốn đơn vị để hiển thị: tối đa 2 số lẻ. */
export const roundUnit = (x: number) => z(Math.round(x * 100) / 100)

/** `qtyChange`/`valueChange` của một dòng thành hai cột nhập và xuất (dòng đặt lại giá: số lượng 0). */
function split(r: Pick<LedgerRow, 'qtyChange' | 'valueChange'>) {
  const inQty = Math.max(r.qtyChange, 0)
  const outQty = Math.max(-r.qtyChange, 0)
  const inValue = r.qtyChange > 0 || (r.qtyChange === 0 && r.valueChange > 0) ? r.valueChange : 0
  const outValue = r.qtyChange < 0 || (r.qtyChange === 0 && r.valueChange < 0) ? -r.valueChange : 0
  return { inQty, outQty, inValue: z(inValue), outValue: z(outValue) }
}

export function stockSummary(opening: Opening, rows: LedgerRow[], products: { id: number; sku: string; name: string }[]): StockSummaryRow[] {
  const byId = new Map<number, StockSummaryRow>()
  const ensure = (p: { id: number; sku: string; name: string }) => {
    let s = byId.get(p.id)
    if (!s) {
      const o = opening.get(p.id) ?? { qty: 0, value: 0 }
      s = { productId: p.id, sku: p.sku, name: p.name, openQty: o.qty, openValue: o.value, inQty: 0, inValue: 0, outQty: 0, outValue: 0, closeQty: 0, closeValue: 0 }
      byId.set(p.id, s)
    }
    return s
  }
  for (const p of products) ensure(p)
  for (const r of rows) {
    const s = ensure({ id: r.productId, sku: r.sku, name: r.name })
    const d = split(r)
    s.inQty += d.inQty
    s.inValue += d.inValue
    s.outQty += d.outQty
    s.outValue += d.outValue - r.cogsAdjust
  }
  const out: StockSummaryRow[] = []
  for (const s of byId.values()) {
    s.closeQty = s.openQty + s.inQty - s.outQty
    s.closeValue = z(s.openValue + s.inValue - s.outValue)
    s.outValue = z(s.outValue)
    const allZero = [s.openQty, s.openValue, s.inQty, s.inValue, s.outQty, s.outValue, s.closeQty, s.closeValue].every((x) => x === 0)
    if (!allZero) out.push(s)
  }
  return out.sort((a, b) => a.sku.localeCompare(b.sku))
}

const dmy = (at: string): string => {
  const [y, m, d] = vnDay(at).split('-')
  return `${d}/${m}/${y}`
}

export function stockCard(open: { qty: number; value: number }, rows: LedgerRow[]): StockCardLine[] {
  const lines: StockCardLine[] = []
  let qty = open.qty
  let value = open.value
  for (const r of rows) {
    const d = split(r)
    qty += r.qtyChange
    value += r.valueChange
    const label = MOVEMENT_LABEL[r.kind]
    lines.push({
      date: dmy(r.occurredAt),
      docCode: r.docCode,
      description: r.note ? `${label}: ${r.note}` : label,
      inQty: d.inQty,
      outQty: d.outQty,
      unitCost: roundUnit(r.unitCost),
      inValue: d.inValue,
      outValue: d.outValue,
      balanceQty: qty,
      balanceValue: z(value),
    })
    if (r.cogsAdjust !== 0) {
      value += r.cogsAdjust
      lines.push({
        date: dmy(r.occurredAt),
        docCode: r.docCode,
        description: COGS_ADJUST_LABEL,
        inQty: 0,
        outQty: 0,
        unitCost: 0,
        inValue: 0,
        // Same column as stockSummary: the adjustment is outgoing value of -cogsAdjust (negative when cogsAdjust is positive).
        outValue: z(-r.cogsAdjust),
        balanceQty: qty,
        balanceValue: z(value),
      })
    }
  }
  return lines
}

/** SKU (theo thứ tự SKU) của các sản phẩm trong báo cáo còn dòng thiếu giá vốn. */
export function missingCost(rows: StockSummaryRow[], costMissingIds: Set<number>): string[] {
  return rows.filter((r) => costMissingIds.has(r.productId)).map((r) => r.sku)
}

/** Dòng cảnh báo trên màn hình: tối đa `max` mã, phần còn lại gộp "và n mã khác". */
export function missingCostText(skus: string[], max = 20): string {
  const head = skus.slice(0, max).join(', ')
  return skus.length > max ? `${head} và ${skus.length - max} mã khác` : head
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

/** Ngày có thật, năm từ 1900 (năm 0000 qua được Date của JS nhưng `::date` của Postgres báo lỗi → 500). */
export const isDay = (v: unknown): v is string => typeof v === 'string' && DAY_RE.test(v) && Number(v.slice(0, 4)) >= 1900 && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v)

/** Kỳ báo cáo: mặc định từ mùng 1 tháng hiện tại (giờ VN) đến hôm nay. Trả lỗi tiếng Việt khi ngày sai. */
export function parsePeriod(from: unknown, to: unknown, now: Date): { from: string; to: string } | { error: string } {
  const today = vnDay(now)
  const f = from === undefined || from === '' ? `${today.slice(0, 8)}01` : from
  const t = to === undefined || to === '' ? today : to
  if (!isDay(f) || !isDay(t)) return { error: 'Ngày phải có dạng YYYY-MM-DD' }
  if (f > t) return { error: 'Từ ngày phải trước hoặc bằng đến ngày' }
  return { from: f, to: t }
}

export type SaleLine = {
  occurredAt: string
  productId: number
  productName: string
  category: string | null
  kind: 'sale' | 'cancel_restore' | 'customer_return' | 'cogs_adjust'
  qty: number
  /** Doanh thu chưa VAT, có dấu: bán dương, hoàn và trả âm. */
  revenue: number
  /** Giá vốn có dấu tương ứng; `cogs_adjust` mang `-cogsAdjust`. */
  cogs: number
}

/** Dòng bán của một kỳ và hai cảnh báo đi kèm (reportData.loadSaleLines). */
export type SaleData = {
  lines: SaleLine[]
  /** Dòng `sale` tính giá vốn 0 vì lúc bán chưa có giá vốn; `skus` không lặp, theo thứ tự gặp. */
  costMissing: { rows: number; skus: string[] }
  /** Dòng bán, hoàn, trả của đơn không còn dòng đơn cho sản phẩm đó: doanh thu tính 0. `orders`: mã đơn, không lặp. */
  unmatched: { rows: number; orders: string[] }
}

/** Các dòng cảnh báo của báo cáo lãi gộp (màn hình và file Excel). */
export function saleWarnings(d: Pick<SaleData, 'costMissing' | 'unmatched'>): string[] {
  const out: string[] = []
  if (d.costMissing.rows > 0) out.push(`Có ${d.costMissing.rows} dòng bán chưa có giá vốn (giá vốn tính 0): ${missingCostText(d.costMissing.skus)}`)
  if (d.unmatched.rows > 0) out.push(`Có ${d.unmatched.rows} dòng bán không còn dòng đơn tương ứng (doanh thu tính 0): ${missingCostText(d.unmatched.orders)}`)
  return out
}

export type ProfitRow = { key: string; label: string; revenue: number; cogs: number; profit: number; margin: number | null }
export type ProfitGroup = 'day' | 'month' | 'product' | 'category'

export const PROFIT_GROUPS: readonly ProfitGroup[] = ['day', 'month', 'product', 'category']
/** Tham số `group` (thiếu thì theo ngày); null khi sai. */
export const profitGroupOf = (v: unknown): ProfitGroup | null => (v === undefined || v === '' ? 'day' : PROFIT_GROUPS.find((g) => g === v) ?? null)

export const PROFIT_GROUP_LABEL: Record<ProfitGroup, string> = { day: 'Ngày', month: 'Tháng', product: 'Mặt hàng', category: 'Danh mục' }

export const UNCATEGORISED = 'Chưa phân loại'

const marginOf = (revenue: number, profit: number) => (revenue === 0 ? null : profit / revenue)

export type GrossProfit = {
  rows: ProfitRow[]
  total: ProfitRow
  /** Phần giá vốn trong `total.cogs` là điều chỉnh giá vốn tồn âm (dòng `cogs_adjust`). */
  cogsAdjust: number
  writeOff: number
  stocktakeDiff: number
  afterLosses: number
}

/** Lãi gộp = doanh thu chưa VAT − giá vốn, gộp theo ngày/tháng (giờ VN), sản phẩm hoặc danh mục. */
export function grossProfit(lines: SaleLine[], extra: { writeOff: number; stocktakeDiff: number }, group: ProfitGroup): GrossProfit {
  const by = new Map<string, ProfitRow>()
  for (const l of lines) {
    const day = vnDay(l.occurredAt)
    const [y, m, d] = day.split('-')
    const [key, label] =
      group === 'day' ? [day, `${d}/${m}/${y}`]
      : group === 'month' ? [`${y}-${m}`, `${m}/${y}`]
      : group === 'product' ? [String(l.productId), l.productName]
      : [l.category ?? '', l.category ?? UNCATEGORISED]
    let r = by.get(key)
    if (!r) {
      r = { key, label, revenue: 0, cogs: 0, profit: 0, margin: null }
      by.set(key, r)
    }
    r.revenue += l.revenue
    r.cogs += l.cogs
  }
  const rows = [...by.values()]
  for (const r of rows) {
    r.revenue = z(r.revenue)
    r.cogs = z(r.cogs)
    r.profit = z(r.revenue - r.cogs)
    r.margin = marginOf(r.revenue, r.profit)
  }
  rows.sort(group === 'day' || group === 'month' ? (a, b) => a.key.localeCompare(b.key) : (a, b) => a.label.localeCompare(b.label, 'vi'))
  const revenue = z(rows.reduce((a, r) => a + r.revenue, 0))
  const cogs = z(rows.reduce((a, r) => a + r.cogs, 0))
  const profit = z(revenue - cogs)
  const total: ProfitRow = { key: 'total', label: 'Tổng cộng', revenue, cogs, profit, margin: marginOf(revenue, profit) }
  const cogsAdjust = z(lines.reduce((a, l) => (l.kind === 'cogs_adjust' ? a + l.cogs : a), 0))
  return { rows, total, cogsAdjust, writeOff: extra.writeOff, stocktakeDiff: extra.stocktakeDiff, afterLosses: z(profit - extra.writeOff - extra.stocktakeDiff) }
}

export type InvoiceRow = {
  docCode: string
  invoiceSymbol: string
  invoiceNo: string
  /** dd/mm/yyyy hoặc rỗng. */
  invoiceDate: string
  supplier: string
  taxCode: string
  /** Tiền hàng chưa VAT; phiếu trả hàng NCC (TL) mang số âm. */
  amount: number
  vatRate: number
  vatAmount: number
}
