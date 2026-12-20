import Link from 'next/link'

import type { RangeKey, ResolvedRange } from '@/lib/staff/period'

import { Button } from './Button'
import { dmy } from './fmt'
import styles from './PeriodPicker.module.css'

const LABEL: Record<RangeKey, string> = {
  today: 'Hôm nay',
  '7d': '7 ngày',
  month: 'Tháng này',
  'last-month': 'Tháng trước',
  quarter: 'Quý này',
  year: 'Năm nay',
  custom: 'Tùy chọn',
}

const DEFAULT_PRESETS: RangeKey[] = ['month', 'last-month', 'quarter', 'year', 'custom']

/** Query giữ các tham số `keep` (bỏ giá trị rỗng và các khóa kỳ) rồi đặt kỳ mới. */
function hrefWith(keep: Record<string, string | undefined>, set: Record<string, string>): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(keep)) if (v && !['range', 'from', 'to', 'page'].includes(k)) q.set(k, v)
  for (const [k, v] of Object.entries(set)) q.set(k, v)
  return `?${q.toString()}`
}

/**
 * Chọn kỳ: nút chọn nhanh là liên kết `?range=…` (giữ tham số `keep`, về trang 1). "Tùy chọn" là form GET hai ô ngày,
 * mở sẵn khi kỳ đang là tùy chọn. Kỳ đang xem ghi bên cạnh bằng ngày cụ thể.
 */
export function PeriodPicker({ range, keep, presets = DEFAULT_PRESETS }: { range: ResolvedRange; keep: Record<string, string | undefined>; presets?: RangeKey[] }) {
  const quick = presets.filter((k) => k !== 'custom')
  const custom = presets.includes('custom')
  return (
    <div className={styles.picker}>
      <div className={styles.quick} role="group" aria-label="Kỳ xem">
        {quick.map((k) => (
          <Link key={k} href={hrefWith(keep, { range: k })} className={styles.opt} aria-current={range.key === k ? 'true' : undefined}>
            {LABEL[k]}
          </Link>
        ))}
      </div>
      {custom && (
        <details className={styles.custom} open={range.key === 'custom'}>
          <summary className={[styles.opt, range.key === 'custom' ? styles.on : ''].filter(Boolean).join(' ')}>{LABEL.custom}</summary>
          <form method="get" className={styles.form}>
            {Object.entries(keep).map(([k, v]) => (v && !['range', 'from', 'to', 'page'].includes(k) ? <input key={k} type="hidden" name={k} value={v} /> : null))}
            <input type="hidden" name="range" value="custom" />
            <label>
              Từ ngày
              <input type="date" name="from" defaultValue={range.from} required />
            </label>
            <label>
              Đến ngày
              <input type="date" name="to" defaultValue={range.to} required />
            </label>
            <Button type="submit">Xem</Button>
          </form>
        </details>
      )}
      <span className={styles.span}>
        {range.from === range.to ? dmy(range.from) : `${dmy(range.from)} – ${dmy(range.to)}`}
      </span>
    </div>
  )
}
