import type { DefaultServerCellComponentProps } from 'payload'

import { money } from '@/components/staff/ui'

import styles from '../fields/fields.module.css'

/** Ô tiền ở danh sách Payload, căn phải: `12.400.000₫`. Ô trống hiện `emptyText` (mặc định "—"), ví dụ "Liên hệ" cho giá bán. */
export function MoneyCell({ cellData, emptyText = '—' }: DefaultServerCellComponentProps & { emptyText?: string }) {
  if (typeof cellData !== 'number') return <span className={`${styles.cellMoney} ${styles.muted}`}>{emptyText}</span>
  return <span className={styles.cellMoney}>{money(cellData)}</span>
}
