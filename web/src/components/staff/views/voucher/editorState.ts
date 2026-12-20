// Trạng thái của trình soạn phiếu kho (kế hoạch mục 4.7c, task T7). Hàm thuần, chạy ở trình duyệt.
// Số trên màn hình chỉ để xem: số lưu là số server tính (voucherBeforeChange). Không lặp kiểm tra của server ngoài
// những gì server bắt buộc khi lưu (có dòng, mọi dòng có số lượng, thuế suất hợp lệ).
import { qty as fmtQty } from '@/components/staff/ui/fmt'
import { roundVnd } from '@/lib/inventory/valuation'
import { VAT_RATES } from '@/lib/inventory/vat'
import { PRICED_TYPES, TAXED_TYPES, VOUCHER_TYPES, type VoucherType } from '@/lib/inventory/voucherTypes'
import type { PastedLine } from '@/lib/staff/pasteLines'
import type { ProductIndexItem } from '@/lib/staff/productIndex'
import type { VoucherDoc } from '@/lib/staff/voucherDoc'

export type EditorLine = {
  key: string
  productId: number
  sku: string
  name: string
  stockQty: number
  avgCost: number
  qty: number | null
  unitCost: number | null
  vatRate: number | null
  note: string
}

export type EditorState = {
  type: VoucherType
  /** Ngày Việt Nam `YYYY-MM-DD`. */
  docDate: string
  supplierId: number | null
  invoiceSymbol: string
  invoiceNo: string
  /** Ngày Việt Nam `YYYY-MM-DD` hoặc ''. */
  invoiceDate: string
  sourceVoucherId: number | null
  orderId: number | null
  reason: string
  lines: EditorLine[]
  dirty: boolean
}

export const isPriced = (type: VoucherType) => PRICED_TYPES.includes(type)
export const isTaxed = (type: VoucherType) => TAXED_TYPES.includes(type)
export const isSet = (type: VoucherType) => VOUCHER_TYPES[type].direction === 'set'

/** Khóa dòng ổn định theo sản phẩm (một mã một dòng); phiếu cũ có mã lặp thì thêm hậu tố. */
function keyFor(lines: readonly { key: string }[], productId: number): string {
  const base = `p${productId}`
  if (!lines.some((l) => l.key === base)) return base
  let i = 2
  while (lines.some((l) => l.key === `${base}-${i}`)) i++
  return `${base}-${i}`
}

export function emptyState(type: VoucherType, docDate: string): EditorState {
  return {
    type,
    docDate,
    supplierId: null,
    invoiceSymbol: '',
    invoiceNo: '',
    invoiceDate: '',
    sourceVoucherId: null,
    orderId: null,
    reason: '',
    lines: [],
    dirty: false,
  }
}

/** Phiếu đã lưu (VoucherDoc) thành trạng thái soạn, chưa có thay đổi. */
export function fromDoc(doc: VoucherDoc): EditorState {
  const lines: EditorLine[] = []
  for (const l of doc.lines) {
    lines.push({
      key: keyFor(lines, l.productId),
      productId: l.productId,
      sku: l.sku,
      name: l.name,
      stockQty: l.stockQty,
      avgCost: l.avgCost,
      qty: l.qty,
      unitCost: l.unitCost,
      vatRate: l.vatRate,
      note: l.note ?? '',
    })
  }
  return {
    type: doc.type,
    docDate: doc.docDate,
    supplierId: doc.supplier?.id ?? null,
    invoiceSymbol: doc.invoiceSymbol ?? '',
    invoiceNo: doc.invoiceNo ?? '',
    invoiceDate: doc.invoiceDate ?? '',
    sourceVoucherId: doc.sourceVoucher?.id ?? null,
    orderId: doc.order?.id ?? null,
    reason: doc.reason ?? '',
    lines,
    dirty: false,
  }
}

/**
 * Dòng mới cho mã `p`. Đơn giá điền sẵn: nhập mua, trả NCC lấy giá nhập gần nhất; tồn đầu kỳ lấy giá vốn bình quân
 * (chưa có thì để trống). Thuế suất theo sản phẩm (phiếu có hóa đơn); để trống thì server điền khi lưu.
 */
export function newLine(type: VoucherType, lines: readonly EditorLine[], p: ProductIndexItem, qty: number | null): EditorLine {
  const unitCost = !isPriced(type) ? null : type === 'opening' ? (p.avgCost > 0 ? p.avgCost : null) : p.lastCost
  return {
    key: keyFor(lines, p.id),
    productId: p.id,
    sku: p.sku,
    name: p.name,
    stockQty: p.stockQty,
    avgCost: p.avgCost,
    qty,
    unitCost,
    vatRate: isTaxed(type) ? p.vatRate : null,
    note: '',
  }
}

/** Thêm mã vào phiếu. Mã đã có: không thêm dòng trùng, số lượng + 1 và tiêu điểm về dòng đó. */
export function addProduct(s: EditorState, p: ProductIndexItem): { state: EditorState; focusKey: string } {
  const found = s.lines.find((l) => l.productId === p.id)
  if (found) {
    const lines = s.lines.map((l) => (l === found ? { ...l, qty: (l.qty ?? 0) + 1 } : l))
    return { state: { ...s, lines, dirty: true }, focusKey: found.key }
  }
  const line = newLine(s.type, s.lines, p, 1)
  return { state: { ...s, lines: [...s.lines, line], dirty: true }, focusKey: line.key }
}

/** Thêm nhiều mã với số lượng trống (chọn sẵn từ Tồn kho: `?products=1,2,3`). Mã đã có thì bỏ qua. */
export function addBlank(s: EditorState, products: readonly ProductIndexItem[]): EditorState {
  let lines = s.lines
  for (const p of products) {
    if (lines.some((l) => l.productId === p.id)) continue
    lines = [...lines, newLine(s.type, lines, p, null)]
  }
  return lines === s.lines ? s : { ...s, lines, dirty: true }
}

/** Mã chưa đếm của phiếu kiểm kê: gõ số đếm thì thành một dòng phiếu thật. */
export function addCounted(s: EditorState, p: ProductIndexItem, qty: number | null): { state: EditorState; key: string } {
  const line = newLine(s.type, s.lines, p, qty)
  return { state: { ...s, lines: [...s.lines, line], dirty: true }, key: line.key }
}

export function updateLine(s: EditorState, key: string, patch: Partial<Pick<EditorLine, 'qty' | 'unitCost' | 'vatRate' | 'note'>>): EditorState {
  return { ...s, lines: s.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)), dirty: true }
}

export function removeLine(s: EditorState, key: string): EditorState {
  return { ...s, lines: s.lines.filter((l) => l.key !== key), dirty: true }
}

type HeaderPatch = Partial<Omit<EditorState, 'type' | 'lines' | 'dirty'>>
export function setFields(s: EditorState, patch: HeaderPatch): EditorState {
  return { ...s, ...patch, dirty: true }
}

/** Đổi cả danh sách dòng (lấy dòng từ phiếu nhập gốc…). */
export function setLines(s: EditorState, lines: EditorLine[]): EditorState {
  return { ...s, lines, dirty: true }
}

/** Dòng "Dán từ Excel": mã mới thêm dòng; mã đã có thì lấy số lượng (và đơn giá) theo bản dán. */
export function addPasted(s: EditorState, pasted: readonly PastedLine[], index: readonly ProductIndexItem[]): EditorState {
  const byId = new Map(index.map((p) => [p.id, p]))
  let lines = s.lines
  for (const x of pasted) {
    const cost = x.unitCost === undefined ? {} : { unitCost: x.unitCost }
    if (lines.some((l) => l.productId === x.productId)) {
      lines = lines.map((l) => (l.productId === x.productId ? { ...l, qty: x.qty, ...cost } : l))
      continue
    }
    const p = byId.get(x.productId) ?? { id: x.productId, sku: x.sku, name: x.name, stockQty: 0, avgCost: 0, vatRate: null, lastCost: null, price: null }
    lines = [...lines, { ...newLine(s.type, lines, p, x.qty), ...cost }]
  }
  return { ...s, lines, dirty: true }
}

/** Thành tiền chưa VAT của dòng; loại phiếu không có giá hoặc dòng chưa đủ số thì null. */
export function lineTotal(type: VoucherType, l: Pick<EditorLine, 'qty' | 'unitCost'>): number | null {
  if (!isPriced(type) || l.qty == null || l.unitCost == null) return null
  return roundVnd(l.qty * l.unitCost)
}

/** Tổng để xem, cùng cách làm tròn với server: mỗi dòng làm tròn, thuế làm tròn một lần cho mỗi thuế suất. */
export function totals(s: EditorState, defaultVat: number): { amount: number; vatAmount: number; total: number } {
  let amount = 0
  const byRate = new Map<number, number>()
  for (const l of s.lines) {
    const a = lineTotal(s.type, l) ?? 0
    amount += a
    if (isTaxed(s.type)) {
      const rate = l.vatRate ?? defaultVat
      byRate.set(rate, (byRate.get(rate) ?? 0) + a)
    }
  }
  let vatAmount = 0
  for (const [rate, base] of byRate) vatAmount += roundVnd((base * rate) / 100)
  return { amount, vatAmount, total: amount + vatAmount }
}

/** Ngày Việt Nam → 12:00 UTC của ngày đó, như ô chọn ngày của Payload lưu. */
const dayInstant = (day: string) => (day ? `${day}T12:00:00.000Z` : null)

/** Thân POST/PATCH cho REST của Payload. Trạng thái, số phiếu, tiền do server đặt. */
export function toPayload(s: EditorState): Record<string, unknown> {
  const priced = isPriced(s.type)
  const taxed = isTaxed(s.type)
  return {
    type: s.type,
    docDate: dayInstant(s.docDate),
    supplier: taxed ? s.supplierId : null,
    invoiceSymbol: taxed ? s.invoiceSymbol.trim() || null : null,
    invoiceNo: taxed ? s.invoiceNo.trim() || null : null,
    invoiceDate: taxed ? dayInstant(s.invoiceDate) : null,
    sourceVoucher: s.type === 'purchase_return' ? s.sourceVoucherId : null,
    order: s.type === 'customer_return' ? s.orderId : null,
    reason: s.type === 'write_off' ? s.reason.trim() || null : null,
    lines: s.lines.map((l) => ({
      product: l.productId,
      qty: l.qty,
      unitCost: priced ? l.unitCost : null,
      vatRate: taxed ? l.vatRate : null,
      note: l.note.trim() || null,
    })),
  }
}

/** Chênh lệch kiểm kê của một dòng đã có số đếm: số đếm − tồn sổ, giá trị theo giá vốn bình quân. */
export function stocktakeDiff(l: Pick<EditorLine, 'stockQty' | 'qty' | 'avgCost'>): { diff: number; value: number; label: 'Thừa' | 'Thiếu' | 'Khớp' } {
  const diff = (l.qty ?? 0) - l.stockQty
  return { diff, value: roundVnd(diff * l.avgCost), label: diff > 0 ? 'Thừa' : diff < 0 ? 'Thiếu' : 'Khớp' }
}

/** Phiếu kiểm kê: các mã có tồn khác 0 chưa nằm trên phiếu, theo SKU. Loại khác: rỗng. */
export function uncounted(s: EditorState, index: readonly ProductIndexItem[]): ProductIndexItem[] {
  if (s.type !== 'stocktake') return []
  const on = new Set(s.lines.map((l) => l.productId))
  return index.filter((p) => p.stockQty !== 0 && !on.has(p.id)).sort((a, b) => (a.sku < b.sku ? -1 : a.sku > b.sku ? 1 : 0))
}

/** Lưu nháp được chưa: server bắt buộc có dòng, mọi dòng có số lượng (≥ 0), đơn giá không âm, thuế suất 0/5/8/10. */
export function canSave(s: EditorState): { ok: boolean; reason?: string } {
  if (!s.lines.length) return { ok: false, reason: 'Phiếu chưa có dòng nào' }
  for (const [i, l] of s.lines.entries()) {
    const n = i + 1
    if (l.qty == null || !Number.isFinite(l.qty)) return { ok: false, reason: `Dòng ${n} chưa có số lượng` }
    if (l.qty < 0) return { ok: false, reason: `Dòng ${n}: số lượng không được âm` }
    if (l.unitCost != null && l.unitCost < 0) return { ok: false, reason: `Dòng ${n}: đơn giá không được âm` }
    if (isTaxed(s.type) && l.vatRate != null && !(VAT_RATES as readonly number[]).includes(l.vatRate)) {
      return { ok: false, reason: `Dòng ${n}: thuế suất chỉ nhận 0, 5, 8 hoặc 10` }
    }
  }
  return { ok: true }
}

/** Nhắc (không chặn) trong hộp thoại ghi sổ. */
export function postWarnings(s: EditorState, index: readonly ProductIndexItem[]): string[] {
  const n = uncounted(s, index).length
  return n ? [`Còn ${fmtQty(n)} mã có tồn chưa đếm. Các mã này giữ nguyên tồn.`] : []
}

/** "Phiếu nhập mua", "Phiếu tồn đầu kỳ"… */
export function voucherTitle(type: VoucherType): string {
  const label = VOUCHER_TYPES[type].label
  return `Phiếu ${label.charAt(0).toLowerCase()}${label.slice(1)}`
}

/** Tên khối dòng hàng theo loại phiếu. */
export const LINES_TITLE: Record<VoucherType, string> = {
  opening: 'Hàng tồn đầu kỳ',
  purchase: 'Hàng nhập',
  purchase_return: 'Hàng trả nhà cung cấp',
  customer_return: 'Hàng khách trả',
  write_off: 'Hàng xuất hủy',
  stocktake: 'Hàng kiểm kê',
}

/**
 * Lời báo lỗi từ thân trả về: endpoint phiếu trả `{ error }`; REST của Payload trả
 * `{ errors: [{ message, data: { errors: [{ message, path }] } }] }` (lỗi từng trường nằm trong `data`).
 */
export function errorText(body: unknown, fallback: string): string {
  if (!body || typeof body !== 'object') return fallback
  const b = body as { error?: unknown; message?: unknown; errors?: { message?: unknown; data?: { errors?: { message?: unknown }[] } }[] }
  if (typeof b.error === 'string' && b.error !== 'unauthorized') return b.error
  const out: string[] = []
  for (const e of b.errors ?? []) {
    const inner = (e.data?.errors ?? []).map((x) => x.message).filter((m): m is string => typeof m === 'string' && m !== '')
    if (inner.length) out.push(...inner)
    else if (typeof e.message === 'string' && e.message) out.push(e.message)
  }
  return out.length ? [...new Set(out)].join('; ') : fallback
}
