import { StatTile } from '@/components/staff/ui'

import styles from '../Reports.module.css'

export type ReportTotal = {
  label: string
  value: string
  hint?: string
  tone?: 'ok' | 'info' | 'warn' | 'danger'
}

/** Ô tổng phía trên bảng báo cáo: các `StatTile` cạnh nhau trong một khung, đường kẻ mảnh giữa các ô. */
export function ReportTotals({ label, items }: { label: string; items: ReportTotal[] }) {
  return (
    <section className={styles.tiles} data-n={items.length} aria-label={label}>
      {items.map((t) => (
        <StatTile key={t.label} {...t} />
      ))}
    </section>
  )
}
