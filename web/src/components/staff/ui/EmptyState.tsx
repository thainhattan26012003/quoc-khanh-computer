import type { ReactNode } from 'react'

import styles from './EmptyState.module.css'

/** Chỗ trống: một câu nói vì sao trống, một câu nói làm gì tiếp, nhiều nhất một hành động. */
export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className={styles.empty}>
      <p className={styles.title}>{title}</p>
      <p className={styles.body}>{body}</p>
      {action && <div className={styles.action}>{action}</div>}
    </div>
  )
}
