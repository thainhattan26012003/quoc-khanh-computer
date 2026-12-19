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

export const isDay = (v: unknown): v is string => typeof v === 'string' && DAY_RE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v)

/** Kỳ báo cáo: mặc định từ mùng 1 tháng hiện tại (giờ VN) đến hôm nay. Trả lỗi tiếng Việt khi ngày sai. */
export function parsePeriod(from: unknown, to: unknown, now: Date): { from: string; to: string } | { error: string } {
  const today = vnDay(now)
  const f = from === undefined || from === '' ? `${today.slice(0, 8)}01` : from
  const t = to === undefined || to === '' ? today : to
  if (!isDay(f) || !isDay(t)) return { error: 'Ngày phải có dạng YYYY-MM-DD' }
  if (f > t) return { error: 'Từ ngày phải trước hoặc bằng đến ngày' }
  return { from: f, to: t }
}
