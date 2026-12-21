// Chạy ở trình duyệt: sổ đăng ký "có thay đổi chưa lưu" dùng chung trong quản trị. Trình soạn phiếu đăng ký; nơi nào
// tự chuyển trang bằng router (bảng lệnh Ctrl+K) hỏi qua `confirmLeave` trước khi đi.

export const UNSAVED_MESSAGE = 'Phiếu có thay đổi chưa lưu. Rời trang và bỏ các thay đổi này?'

export type UnsavedGuard = {
  /** true khi đang có thay đổi chưa lưu. */
  dirty: () => boolean
  /** Người dùng đã đồng ý rời: thôi chặn (beforeunload, Back) để trang đổi mà không hỏi lần nữa. */
  release: () => void
}

const guards = new Set<UnsavedGuard>()

/** Đăng ký một nơi có thể có thay đổi chưa lưu. Trả về hàm hủy đăng ký (gọi khi gỡ component). */
export function registerUnsaved(guard: UnsavedGuard): () => void {
  guards.add(guard)
  return () => {
    guards.delete(guard)
  }
}

/**
 * Trước khi tự chuyển trang tới `to`: không có gì chưa lưu, hoặc `to` chính là trang đang mở (cùng đường dẫn và tham
 * số), thì `true` mà không hỏi và vẫn giữ chặn; có thì hỏi. Đồng ý thì các nơi đăng ký thôi chặn rồi trả `true`; không
 * đồng ý thì `false`, trang đứng yên và dữ liệu giữ nguyên.
 */
export function confirmLeave(
  to?: string,
  ask: (message: string) => boolean = (m) => window.confirm(m),
  here: () => string = () => window.location.href,
): boolean {
  if (to !== undefined) {
    const cur = new URL(here())
    const next = new URL(to, cur)
    if (next.origin === cur.origin && next.pathname === cur.pathname && next.search === cur.search) return true
  }
  const dirty = [...guards].filter((g) => g.dirty())
  if (!dirty.length) return true
  if (!ask(UNSAVED_MESSAGE)) return false
  for (const g of dirty) g.release()
  return true
}
