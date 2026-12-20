import { ArrowDown, ArrowUp } from '@phosphor-icons/react/dist/ssr'
import Link from 'next/link'

import styles from './StatTile.module.css'

type Delta = { pct: number | null; goodWhen: 'up' | 'down' }

/** Chênh lệch so với kỳ trước: mũi tên + dấu + màu (xanh khi tốt, đỏ khi xấu), kèm câu đầy đủ cho trình đọc màn hình. */
function DeltaLine({ pct, goodWhen }: Delta) {
  if (pct == null || !Number.isFinite(pct)) return <p className={styles.delta}>Kỳ trước không có số liệu</p>
  const r = Math.round(pct * 100)
  if (r === 0) {
    return (
      <p className={styles.delta}>
        <span className={styles.chg}>0%</span> <span aria-hidden="true">so với kỳ trước</span>
        <span className={styles.sr}>Không đổi so với kỳ trước</span>
      </p>
    )
  }
  const up = r > 0
  const good = up === (goodWhen === 'up')
  const Arrow = up ? ArrowUp : ArrowDown
  const text = `${up ? '+' : '−'}${Math.abs(r)}%`
  return (
    <p className={styles.delta}>
      <span className={styles.chg} data-good={String(good)} aria-hidden="true">
        <Arrow className={styles.arrow} />
        {text}
      </span>{' '}
      <span aria-hidden="true">so với kỳ trước</span>
      <span className={styles.sr}>{`${up ? 'Tăng' : 'Giảm'} ${Math.abs(r)}% so với kỳ trước`}</span>
    </p>
  )
}

/**
 * Một ô chỉ số: nhãn, số (28px), chênh lệch, chú thích. Đặt nhiều ô cạnh nhau trong một khung (panel) của màn hình:
 * ô sau có đường kẻ trái mảnh, không phải lưới thẻ có bóng. `href`: cả ô là liên kết. `tone`: dấu màu nhỏ trước nhãn.
 */
export function StatTile({ label, value, delta, hint, href, tone }: { label: string; value: string; delta?: Delta; hint?: string; href?: string; tone?: 'ok' | 'info' | 'warn' | 'danger' }) {
  const body = (
    <>
      <p className={styles.label}>
        {tone && <span className={`${styles.dot} ${styles[tone]}`} aria-hidden="true" />}
        {label}
      </p>
      <p className={styles.value}>{value}</p>
      {delta && <DeltaLine {...delta} />}
      {hint && <p className={styles.hint}>{hint}</p>}
    </>
  )
  return href ? (
    <Link href={href} className={`${styles.tile} ${styles.link}`}>
      {body}
    </Link>
  ) : (
    <div className={styles.tile}>{body}</div>
  )
}
