import { InventoryError } from './errors'
import type { MovementKind } from './valuation'

export type VoucherType = 'opening' | 'purchase' | 'purchase_return' | 'customer_return' | 'write_off' | 'stocktake'
export type VoucherStatus = 'draft' | 'posted' | 'cancelled'

/** `set` vouchers (DK, KK) store the target quantity, not the difference (spec "Loại phiếu"). */
export const VOUCHER_TYPES: Record<
  VoucherType,
  { prefix: 'DK' | 'NM' | 'TL' | 'KT' | 'XH' | 'KK'; label: string; kind: MovementKind; direction: 'in' | 'out' | 'set' }
> = {
  opening: { prefix: 'DK', label: 'Tồn đầu kỳ', kind: 'opening', direction: 'set' },
  purchase: { prefix: 'NM', label: 'Nhập mua', kind: 'purchase', direction: 'in' },
  purchase_return: { prefix: 'TL', label: 'Trả nhà cung cấp', kind: 'purchase_return', direction: 'out' },
  customer_return: { prefix: 'KT', label: 'Khách trả hàng', kind: 'customer_return', direction: 'in' },
  write_off: { prefix: 'XH', label: 'Xuất hủy', kind: 'write_off', direction: 'out' },
  stocktake: { prefix: 'KK', label: 'Kiểm kê', kind: 'stocktake', direction: 'set' },
}

export const VOUCHER_STATUS_LABEL: Record<VoucherStatus, string> = { draft: 'Nháp', posted: 'Đã ghi sổ', cancelled: 'Đã hủy' }

/** Types whose lines carry a unit cost typed by the accountant. */
export const PRICED_TYPES: readonly VoucherType[] = ['opening', 'purchase', 'purchase_return']
/** Types whose lines carry a VAT rate (purchase invoices). */
export const TAXED_TYPES: readonly VoucherType[] = ['purchase', 'purchase_return']

const VN_OFFSET_MS = 7 * 3600_000 // Asia/Ho_Chi_Minh, no DST

/** The Vietnam calendar day (`YYYY-MM-DD`) of an instant. A bare `YYYY-MM-DD` comes back unchanged. */
export function vnDay(at: string | Date): string {
  const t = typeof at === 'string' ? Date.parse(at) : at.getTime()
  if (Number.isNaN(t)) throw new Error(`Ngày không hợp lệ: ${String(at)}`)
  return new Date(t + VN_OFFSET_MS).toISOString().slice(0, 10)
}

/** `NM-2612-0001`: type prefix, yymm of the voucher's Vietnam day, 4-digit sequence (numbered per type and month). */
export function voucherCode(type: VoucherType, docDate: string, seq: number): string {
  const day = vnDay(docDate)
  return `${VOUCHER_TYPES[type].prefix}-${day.slice(2, 4)}${day.slice(5, 7)}-${String(seq).padStart(4, '0')}`
}

/**
 * The ledger instant of a voucher dated `docDate` (a Vietnam day `YYYY-MM-DD`), spec "Quy tắc tính giá trị":
 * dated today → the posting time; backdated → the start of that day for stock coming in (DK, NM, KT), the end
 * of it for stock going out and for a count (TL, XH, KK: the count then sees everything that day). Never after today.
 */
export function occurredAtFor(type: VoucherType, docDate: string, now: Date): string {
  const day = vnDay(docDate)
  const today = vnDay(now)
  if (day > today) throw new InventoryError(400, 'Ngày chứng từ không được sau hôm nay')
  if (day === today) return now.toISOString()
  // DK is a `set` voucher like KK, but an opening balance is the stock at the start of its day.
  const startOfDay = VOUCHER_TYPES[type].direction === 'in' || type === 'opening'
  return new Date(`${day}T${startOfDay ? '00:00:00.000' : '23:59:59.999'}+07:00`).toISOString()
}

export type VoucherDraft = {
  type: VoucherType
  supplier?: unknown
  order?: unknown
  reason?: string | null
  lines: { product: number; qty: number | null; unitCost?: number | null }[]
}

/** What stops a voucher from being posted, in reading order (header, lines, repeated products). Empty: it can be posted. */
export function voucherProblems(v: VoucherDraft): string[] {
  const out: string[] = []
  if ((v.type === 'purchase' || v.type === 'purchase_return') && v.supplier == null) out.push('Thiếu nhà cung cấp')
  if (v.type === 'customer_return' && v.order == null) out.push('Thiếu đơn hàng gốc')
  if (v.type === 'write_off' && !v.reason?.trim()) out.push('Thiếu lý do xuất hủy')
  if (!v.lines.length) out.push('Phiếu chưa có dòng nào')

  const isSet = VOUCHER_TYPES[v.type].direction === 'set'
  const priced = PRICED_TYPES.includes(v.type)
  const rowsOf = new Map<number, number[]>()
  v.lines.forEach((l, i) => {
    const n = i + 1
    const qtyOk = typeof l.qty === 'number' && Number.isInteger(l.qty) && (isSet ? l.qty >= 0 : l.qty > 0)
    if (!qtyOk) out.push(`Dòng ${n}: số lượng phải là số nguyên${isSet ? ', không âm' : ' lớn hơn 0'}`)
    if (priced) {
      if (typeof l.unitCost !== 'number' || !Number.isFinite(l.unitCost)) out.push(`Dòng ${n}: thiếu đơn giá`)
      else if (l.unitCost < 0) out.push(`Dòng ${n}: đơn giá không được âm`)
    }
    rowsOf.set(l.product, [...(rowsOf.get(l.product) ?? []), n])
  })
  for (const rows of rowsOf.values()) if (rows.length > 1) out.push(`Sản phẩm lặp ở dòng ${rows.join(', ')}`)
  return out
}
