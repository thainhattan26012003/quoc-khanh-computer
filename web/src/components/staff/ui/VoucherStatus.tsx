import { VOUCHER_STATUS_LABEL, type VoucherStatus as Status } from '@/lib/inventory/voucherTypes'

import styles from './VoucherStatus.module.css'

/** Trạng thái phiếu kho: Nháp (viền đứt), Đã ghi sổ (con dấu), Đã hủy (gạch ngang). */
export function VoucherStatus({ status }: { status: Status }) {
  return <span className={`${styles.vs} ${styles[status]}`}>{VOUCHER_STATUS_LABEL[status]}</span>
}
