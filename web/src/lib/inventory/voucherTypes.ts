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
