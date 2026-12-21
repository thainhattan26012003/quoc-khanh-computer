'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'

import type { Todo } from '@/lib/staff/todo'

import styles from './StaffNav.module.css'

const POLL_MS = 60_000

/**
 * Số việc tồn đọng cho huy hiệu menu: gọi `GET /api/staff/todo` khi mở trang, khi đổi trang, khi tab hiện lại và mỗi
 * 60 giây lúc tab đang hiện. Lỗi mạng thì giữ số cũ (huy hiệu không nhấp nháy về trống).
 */
export function useStaffTodo(): Todo | null {
  const pathname = usePathname()
  const [todo, setTodo] = useState<Todo | null>(null)

  useEffect(() => {
    let alive = true
    const load = async () => {
      try {
        const res = await fetch('/api/staff/todo', {
          credentials: 'same-origin',
          cache: 'no-store',
        })
        if (res.ok && alive) setTodo((await res.json()) as Todo)
      } catch {
        // Mất mạng: thử lại ở lượt sau.
      }
    }
    void load()
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, POLL_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [pathname])

  return todo
}

export type BadgeTone = 'info' | 'warn'

/**
 * Tên của mục menu có huy hiệu, đọc liền một câu: "Phiếu kho, 2 phiếu nháp". Đặt làm `aria-label` của liên kết; chữ
 * nhìn thấy ("Phiếu kho 2") vẫn nằm trọn trong tên (axe label-content-name-mismatch bỏ dấu câu khi so).
 */
export const badgeLabel = (label: string, count: number, suffix: string) => `${label}, ${count.toLocaleString('vi-VN')} ${suffix}`

/**
 * Huy hiệu số cạnh mục menu (tên đầy đủ nằm ở `aria-label` của liên kết, xem `badgeLabel`). Số đổi thì mờ chuyển
 * (H9): `key` theo số để phần tử dựng lại và chạy lại hoạt ảnh.
 */
export function NavBadge({ count, tone }: { count: number; tone: BadgeTone }) {
  return (
    <span key={count} className={`${styles.badge} ${tone === 'info' ? styles.toneInfo : styles.toneWarn}`} data-testid="nav-badge">
      {count.toLocaleString('vi-VN')}
    </span>
  )
}
