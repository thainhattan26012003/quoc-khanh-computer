import { ArrowDownLeft, ArrowUpRight, Equals } from '@phosphor-icons/react/dist/ssr'

import { VOUCHER_TYPES, type VoucherType } from '@/lib/inventory/voucherTypes'

import styles from './VoucherTypeChip.module.css'

const ICON = { in: ArrowDownLeft, out: ArrowUpRight, set: Equals } as const

/** Loại phiếu: mũi tên vào kho / ra kho / đặt bằng, mã loại và tên (`NM · Nhập mua`). */
export function VoucherTypeChip({ type }: { type: VoucherType }) {
  const t = VOUCHER_TYPES[type]
  const Icon = ICON[t.direction]
  return (
    <span className={`${styles.chip} ${styles[t.direction]}`}>
      <Icon className={styles.icon} aria-hidden="true" />
      <b className={styles.prefix}>{t.prefix}</b>
      {` · ${t.label}`}
    </span>
  )
}
