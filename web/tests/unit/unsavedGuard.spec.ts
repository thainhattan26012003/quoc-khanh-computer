import { describe, expect, it, vi } from 'vitest'

import { confirmLeave, registerUnsaved, UNSAVED_MESSAGE } from '@/lib/staff/unsavedGuard'

describe('confirmLeave', () => {
  it('không có nơi nào chưa lưu: đi luôn, không hỏi', () => {
    const ask = vi.fn(() => false)
    const off = registerUnsaved({ dirty: () => false, release: vi.fn() })
    expect(confirmLeave(ask)).toBe(true)
    expect(ask).not.toHaveBeenCalled()
    off()
  })

  it('có thay đổi, người dùng ở lại: false, vẫn chặn', () => {
    const release = vi.fn()
    const off = registerUnsaved({ dirty: () => true, release })
    const ask = vi.fn(() => false)
    expect(confirmLeave(ask)).toBe(false)
    expect(ask).toHaveBeenCalledWith(UNSAVED_MESSAGE)
    expect(release).not.toHaveBeenCalled()
    off()
  })

  it('có thay đổi, người dùng đồng ý rời: thôi chặn rồi trả true', () => {
    const release = vi.fn()
    const off = registerUnsaved({ dirty: () => true, release })
    expect(confirmLeave(() => true)).toBe(true)
    expect(release).toHaveBeenCalledTimes(1)
    off()
  })

  it('hủy đăng ký thì không còn chặn', () => {
    const off = registerUnsaved({ dirty: () => true, release: vi.fn() })
    off()
    const ask = vi.fn(() => false)
    expect(confirmLeave(ask)).toBe(true)
    expect(ask).not.toHaveBeenCalled()
  })
})
