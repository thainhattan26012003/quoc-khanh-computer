'use client'

import { useAuth } from '@payloadcms/ui'
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import type { ProductIndexItem } from '@/lib/staff/productIndex'

import { indexAction, type IndexState } from './commandPalette/localSearch'
import { PaletteDialog } from './commandPalette/PaletteDialog'

/**
 * Hợp đồng mở/đóng bảng lệnh (Ctrl+K), dùng chung cho nút tìm ở menu trái và mọi chỗ khác:
 * - `useCommandPalette()` trả `{ isOpen, openPalette, closePalette }`; `openPalette(query?)` mở bảng, `query` điền sẵn
 *   vào ô tìm (lấy lại qua `initialQuery`).
 * - Ctrl+K (Cmd+K trên Mac) ở bất cứ đâu trong quản trị: mở, hoặc đóng nếu đang mở; bỏ qua nếu sự kiện đã bị
 *   `preventDefault()` ở chỗ khác. Phím `/` cũng mở, trừ khi đang gõ trong ô nhập.
 * Provider đứng ở `admin.components.providers` nên bọc cả menu trái lẫn màn hình. Chưa đăng nhập thì phím tắt không mở.
 * Thân bảng (hộp thoại, tìm, các mục) nằm trong thư mục `commandPalette/`.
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

const isEditable = (t: EventTarget | null) =>
  t instanceof HTMLElement &&
  (t.isContentEditable ||
    t.tagName === 'INPUT' ||
    t.tagName === 'TEXTAREA' ||
    t.tagName === 'SELECT')

export function CommandPalette({ children }: { children?: ReactNode }) {
  const { user } = useAuth()
  const [isOpen, setOpen] = useState(false)
  const [initialQuery, setInitialQuery] = useState('')
  const [index, setIndex] = useState<IndexState>({ status: 'idle', items: [], loadedAt: null })
  // Chỗ có tiêu điểm lúc mở: đóng bảng thì trả tiêu điểm về đó.
  const returnFocus = useRef<HTMLElement | null>(null)
  const indexInFlight = useRef(false)
  const live = useRef({ isOpen, signedIn: Boolean(user), index })
  useEffect(() => {
    live.current = { isOpen, signedIn: Boolean(user), index }
  })

  /**
   * Danh mục sản phẩm (stale-while-revalidate): lần đầu mở thì nạp; mở lại khi bản đang có cũ quá 60 giây thì vẫn
   * tìm ngay trên bản đó và nạp lại ở nền, xong thì thay (mã mới tạo, tồn mới). Nạp lại ở nền mà lỗi thì giữ bản cũ.
   */
  const loadIndex = useCallback(async () => {
    const action = indexAction(live.current.index, indexInFlight.current, Date.now())
    if (action === 'none') return
    indexInFlight.current = true
    if (action === 'load') setIndex((s) => ({ ...s, status: 'loading' }))
    try {
      const res = await fetch('/api/staff/products-index', {
        credentials: 'same-origin',
        cache: 'no-store',
      })
      if (!res.ok) throw new Error(String(res.status))
      const { items } = (await res.json()) as { items: ProductIndexItem[] }
      setIndex({ status: 'ready', items, loadedAt: Date.now() })
    } catch {
      if (action === 'load') setIndex((s) => ({ ...s, status: 'error' }))
    } finally {
      indexInFlight.current = false
    }
  }, [])

  const open = useCallback(
    (query = '') => {
      if (!live.current.isOpen) {
        const el = document.activeElement
        returnFocus.current = el instanceof HTMLElement && el !== document.body ? el : null
      }
      setInitialQuery(query)
      setOpen(true)
      void loadIndex()
    },
    [loadIndex],
  )
  const close = useCallback(() => setOpen(false), [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Chỗ khác đã xử lý phím này (ô soạn thảo, hộp thoại…): để yên.
      if (e.defaultPrevented || !live.current.signedIn) return
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (live.current.isOpen) close()
        else open()
      } else if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !live.current.isOpen &&
        !isEditable(e.target)
      ) {
        e.preventDefault()
        open()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, close])

  useEffect(() => {
    if (isOpen) return
    const el = returnFocus.current
    returnFocus.current = null
    if (el?.isConnected) el.focus({ preventScroll: true })
  }, [isOpen])

  const api = useMemo<CommandPaletteApi>(
    () => ({ isOpen, initialQuery, openPalette: open, closePalette: close }),
    [isOpen, initialQuery, open, close],
  )

  return (
    <PaletteContext value={api}>
      {children}
      {isOpen && (
        <PaletteDialog
          initialQuery={initialQuery}
          index={index}
          retryIndex={() => void loadIndex()}
          onClose={close}
        />
      )}
    </PaletteContext>
  )
}
