'use client'

import { createContext, use, useEffect, useMemo, useState, type ReactNode } from 'react'

/**
 * Hợp đồng mở/đóng bảng lệnh (Ctrl+K), dùng chung cho nút tìm ở menu trái và mọi chỗ khác:
 * - `useCommandPalette()` trả `{ isOpen, openPalette, closePalette }`; `openPalette(query?)` mở bảng, `query` điền sẵn
 *   vào ô tìm (lấy lại qua `initialQuery`).
 * - Ctrl+K (Cmd+K trên Mac) ở bất cứ đâu trong quản trị: mở, hoặc đóng nếu đang mở; bỏ qua nếu sự kiện đã bị
 *   `preventDefault()` ở chỗ khác.
 * Provider đứng ở `admin.components.providers` nên bọc cả menu trái lẫn màn hình.
 * Thân tạm (T3): chưa vẽ bảng, chỉ giữ trạng thái; task bảng lệnh vẽ hộp thoại khi `isOpen`, giữ tên export.
 */
export type CommandPaletteApi = {
  isOpen: boolean
  /** Chữ điền sẵn khi mở (mặc định rỗng). */
  initialQuery: string
  openPalette: (query?: string) => void
  closePalette: () => void
}

const PaletteContext = createContext<CommandPaletteApi | null>(null)

export function useCommandPalette(): CommandPaletteApi {
  const api = use(PaletteContext)
  if (!api)
    throw new Error('useCommandPalette phải nằm trong CommandPalette (admin.components.providers)')
  return api
}

export function CommandPalette({ children }: { children?: ReactNode }) {
  const [isOpen, setOpen] = useState(false)
  const [initialQuery, setInitialQuery] = useState('')

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Chỗ khác đã xử lý phím này (ô soạn thảo, hộp thoại…): để yên.
      if (e.defaultPrevented) return
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setInitialQuery('')
        setOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const api = useMemo<CommandPaletteApi>(
    () => ({
      isOpen,
      initialQuery,
      openPalette: (query = '') => {
        setInitialQuery(query)
        setOpen(true)
      },
      closePalette: () => setOpen(false),
    }),
    [isOpen, initialQuery],
  )

  return <PaletteContext value={api}>{children}</PaletteContext>
}
