'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

const REFRESH_MS = 20_000

/**
 * Dựng lại phần server của Hộp thư (danh sách hội thoại) mỗi 20 giây khi tab đang hiện, để hội thoại mới và trạng thái
 * mới hiện ra mà không phải tải lại trang. `router.refresh()` giữ nguyên trạng thái phía trình duyệt (ô đang gõ…).
 */
export function AutoRefresh() {
  const router = useRouter()
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh()
    }, REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [router])
  return null
}
