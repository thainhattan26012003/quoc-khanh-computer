import Link from 'next/link'
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react'

import styles from './Button.module.css'

export type ButtonProps = {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'md' | 'lg'
  /** Có `href` thì là liên kết (next/link); khi `disabled` hoặc `busy` thì thành nút bị khóa. */
  href?: string
  /** Đang chạy: khóa nút và hiện vòng xoay nhỏ. */
  busy?: boolean
  icon?: ReactNode
  /** Chỉ với `href`: tải file thay vì mở trang (Link không chặn cú bấm có `download`). */
  download?: boolean | string
  /** Chỉ với `href`: `false` để Link không tải trước (ví dụ endpoint dựng file). */
  prefetch?: boolean
} & ButtonHTMLAttributes<HTMLButtonElement>

/** Nút của quản trị. `primary` (nền cam) chỉ dùng cho một nút chính mỗi màn hình; `danger` (nền đỏ) cho nút xác nhận việc không hoàn tác được. Mặc định `type="button"`. */
export function Button({ variant = 'secondary', size = 'md', href, busy = false, icon, className, children, type, disabled, download, prefetch, ...rest }: ButtonProps) {
  const cls = [styles.btn, styles[variant], size === 'lg' ? styles.lg : '', className].filter(Boolean).join(' ')
  const inner = (
    <>
      {busy ? <span className={styles.spin} aria-hidden="true" /> : icon ? <span className={styles.icon} aria-hidden="true">{icon}</span> : null}
      {children}
    </>
  )
  if (href && !disabled && !busy) {
    // Thuộc tính chỉ có nghĩa với <button> (form…) bị bỏ; còn lại (onClick, data-*, aria-*, id…) chuyển sang liên kết.
    const { form: _form, formAction: _formAction, formEncType: _formEncType, formMethod: _formMethod, formNoValidate: _formNoValidate, formTarget: _formTarget, name: _name, value: _value, ...anchor } = rest
    return (
      <Link {...(anchor as AnchorHTMLAttributes<HTMLAnchorElement>)} href={href} className={cls} download={download === true ? '' : download} prefetch={prefetch}>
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
