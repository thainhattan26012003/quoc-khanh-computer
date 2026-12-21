import { describe, expect, it, vi } from 'vitest'

import { confirmLeave, registerUnsaved, UNSAVED_MESSAGE } from '@/lib/staff/unsavedGuard'

describe('confirmLeave', () => {
  it('không có nơi nào chưa lưu: đi luôn, không hỏi', () => {
    const ask = vi.fn(() => false)
    const off = registerUnsaved({ dirty: () => false, release: vi.fn() })
    expect(confirmLeave(undefined, ask)).toBe(true)
    expect(ask).not.toHaveBeenCalled()
    off()
  })

  it('có thay đổi, người dùng ở lại: false, vẫn chặn', () => {
    const release = vi.fn()
    const off = registerUnsaved({ dirty: () => true, release })
    const ask = vi.fn(() => false)
    expect(confirmLeave(undefined, ask)).toBe(false)
    expect(ask).toHaveBeenCalledWith(UNSAVED_MESSAGE)
    expect(release).not.toHaveBeenCalled()
    off()
  })

  it('có thay đổi, người dùng đồng ý rời: thôi chặn rồi trả true', () => {
    const release = vi.fn()
    const off = registerUnsaved({ dirty: () => true, release })
    expect(confirmLeave(undefined, () => true)).toBe(true)
    expect(release).toHaveBeenCalledTimes(1)
    off()
  })

  it('đích là chính trang đang mở (vd. Tạo phiếu kiểm kê khi đang ở phiếu kiểm kê mới): không hỏi, vẫn giữ chặn', () => {
    const release = vi.fn()
    const off = registerUnsaved({ dirty: () => true, release })
    const ask = vi.fn(() => true)
    const here = () => 'http://localhost/admin/kho/phieu/moi?type=stocktake'
    expect(confirmLeave('/admin/kho/phieu/moi?type=stocktake', ask, here)).toBe(true)
    expect(ask).not.toHaveBeenCalled()
    expect(release).not.toHaveBeenCalled()
    // Khác tham số là trang khác: vẫn hỏi.
    expect(confirmLeave('/admin/kho/phieu/moi?type=purchase', ask, here)).toBe(true)
    expect(ask).toHaveBeenCalledTimes(1)
    expect(release).toHaveBeenCalledTimes(1)
    off()
  })

  it('hủy đăng ký thì không còn chặn', () => {
    const off = registerUnsaved({ dirty: () => true, release: vi.fn() })
    off()
    const ask = vi.fn(() => false)
    expect(confirmLeave(undefined, ask)).toBe(true)
    expect(ask).not.toHaveBeenCalled()
  })
})
