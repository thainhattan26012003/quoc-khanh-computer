'use client'

import { WarningCircle } from '@phosphor-icons/react/dist/ssr'
import { useEffect, useId, useRef, type ReactNode } from 'react'

import styles from './Dialog.module.css'

const EXIT_MS = 140

/**
 * Hộp thoại trên `<dialog>` gốc: `showModal()` cho bẫy tiêu điểm và nền mờ của trình duyệt, Esc gọi `onClose`.
 * Mở/đóng do cha điều khiển bằng `open`. Vào 180ms, ra 140ms (H5); dưới 720px là ngăn kéo trượt từ đáy.
 */
export function Dialog({ open, onClose, title, children, footer, tone }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer: ReactNode; tone?: 'danger' }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open) {
      delete d.dataset.closing
      if (!d.open) {
        if (typeof d.showModal === 'function') d.showModal()
        else d.setAttribute('open', '')
      }
      return
    }
    if (!d.open) return
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) {
      d.close()
      return
    }
    d.dataset.closing = ''
    const t = setTimeout(() => {
      delete d.dataset.closing
      d.close()
    }, EXIT_MS)
    return () => clearTimeout(t)
  }, [open])

  return (
    <dialog
      ref={ref}
      className={[styles.dialog, tone === 'danger' ? styles.danger : ''].filter(Boolean).join(' ')}
      aria-labelledby={titleId}
      onCancel={(e) => {
        // Esc: để cha đóng qua `open`, hoạt ảnh thoát vẫn chạy.
        e.preventDefault()
        onCloseRef.current()
      }}
    >
      <div className={styles.head}>
        {tone === 'danger' && <WarningCircle className={styles.icon} aria-hidden="true" />}
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
      </div>
      <div className={styles.body}>{children}</div>
      <div className={styles.foot}>{footer}</div>
    </dialog>
  )
}
