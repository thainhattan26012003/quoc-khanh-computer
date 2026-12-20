import { CheckCircle, Info, Warning, WarningCircle } from '@phosphor-icons/react/dist/ssr'
import type { ReactNode } from 'react'

import styles from './Notice.module.css'

const ICON = { info: Info, warn: Warning, danger: WarningCircle, ok: CheckCircle } as const

/** Thông báo trong trang. `danger` là `role="alert"` (đọc ngay), còn lại `role="status"`. */
export function Notice({ tone, title, children, action }: { tone: 'info' | 'warn' | 'danger' | 'ok'; title?: string; children: ReactNode; action?: ReactNode }) {
  const Icon = ICON[tone]
  return (
    <div className={`${styles.notice} ${styles[tone]}`} role={tone === 'danger' ? 'alert' : 'status'}>
      <Icon className={styles.icon} aria-hidden="true" />
      <div className={styles.body}>
        {title && <p className={styles.title}>{title}</p>}
        <div>{children}</div>
      </div>
      {action && <div className={styles.action}>{action}</div>}
    </div>
  )
}
