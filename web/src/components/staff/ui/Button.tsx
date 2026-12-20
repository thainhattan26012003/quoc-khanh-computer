import Link from 'next/link'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

import styles from './Button.module.css'

export type ButtonProps = {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'md' | 'lg'
  /** Có `href` thì là liên kết (next/link); khi `disabled` hoặc `busy` thì thành nút bị khóa. */
  href?: string
  /** Đang chạy: khóa nút và hiện vòng xoay nhỏ. */
  busy?: boolean
  icon?: ReactNode
} & ButtonHTMLAttributes<HTMLButtonElement>

/** Nút của quản trị. `primary` (nền cam) chỉ dùng cho một nút chính mỗi màn hình; `danger` (nền đỏ) cho nút xác nhận việc không hoàn tác được. Mặc định `type="button"`. */
export function Button({ variant = 'secondary', size = 'md', href, busy = false, icon, className, children, type, disabled, ...rest }: ButtonProps) {
  const cls = [styles.btn, styles[variant], size === 'lg' ? styles.lg : '', className].filter(Boolean).join(' ')
  const inner = (
    <>
      {busy ? <span className={styles.spin} aria-hidden="true" /> : icon ? <span className={styles.icon} aria-hidden="true">{icon}</span> : null}
      {children}
    </>
  )
  if (href && !disabled && !busy) {
    const { id, title, style, tabIndex, role, 'aria-label': ariaLabel, 'aria-describedby': ariaDescribedby } = rest
    return (
      <Link href={href} className={cls} id={id} title={title} style={style} tabIndex={tabIndex} role={role} aria-label={ariaLabel} aria-describedby={ariaDescribedby}>
        {inner}
      </Link>
    )
  }
  return (
    <button {...rest} type={type ?? 'button'} className={cls} disabled={disabled || busy} aria-busy={busy || undefined}>
      {inner}
    </button>
  )
}
