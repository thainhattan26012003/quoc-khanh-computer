import { VOUCHER_STATUS_LABEL, type VoucherStatus } from '@/lib/inventory/voucherTypes'

import styles from './VoucherEditor.module.css'

/**
 * Con dấu trạng thái ở đầu phiếu: Nháp (viền đứt), Đã ghi sổ (viền mực đôi, nghiêng), Đã hủy (gạch ngang).
 * `slam`: phiếu vừa ghi sổ xong, con dấu đóng xuống một lần (H1).
 */
export function Stamp({ status, slam = false }: { status: VoucherStatus; slam?: boolean }) {
  return (
    <span data-testid="voucher-stamp" className={[styles.stamp, styles[status], slam ? styles.slam : ''].filter(Boolean).join(' ')}>
      {VOUCHER_STATUS_LABEL[status]}
    </span>
  )
}
