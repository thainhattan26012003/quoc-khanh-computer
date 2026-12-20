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
 * Huy hiệu số cạnh mục menu. Số nhìn thấy nằm trong tên của liên kết, phần chữ chỉ dành cho trình đọc màn hình:
 * liên kết đọc liền một câu "Đơn hàng, 3 đơn mới" mà chữ nhìn thấy ("Đơn hàng 3") vẫn nằm trọn trong tên (axe
 * label-content-name-mismatch). Số đổi thì mờ chuyển (H9): `key` theo số để phần tử dựng lại và chạy lại hoạt ảnh.
 */
export function NavBadge({ count, tone, suffix }: { count: number; tone: BadgeTone; suffix: string }) {
  return (
    <>
      <span className={styles.sr}>, </span>
      <span
        key={count}
        className={`${styles.badge} ${tone === 'info' ? styles.toneInfo : styles.toneWarn}`}
        data-testid="nav-badge"
      >
        {count.toLocaleString('vi-VN')}
      </span>
      <span className={styles.sr}> {suffix}</span>
    </>
  )
}
