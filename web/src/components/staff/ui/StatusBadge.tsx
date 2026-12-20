import type { ReactNode } from 'react'

import styles from './StatusBadge.module.css'

export type Tone = 'ok' | 'danger' | 'info' | 'warn' | 'neutral'

/**
 * Nhãn trạng thái: chữ màu trên nền nhạt cùng nghĩa (mục 4.2). Màu không bao giờ là tín hiệu duy nhất: luôn có chữ.
 * `stamp`: kiểu con dấu (viền mực đôi, nghiêng nhẹ) cho trạng thái đã chốt.
 */
export function StatusBadge({ tone, stamp = false, children }: { tone: Tone; stamp?: boolean; children: ReactNode }) {
  return <span className={[styles.badge, styles[tone], stamp ? styles.stamp : ''].filter(Boolean).join(' ')}>{children}</span>
}
