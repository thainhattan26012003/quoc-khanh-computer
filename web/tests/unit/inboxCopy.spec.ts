import { describe, expect, it } from 'vitest'

import { notifyText, reasonLabel } from '@/lib/inbox/copy'
import { isSending, isUnanswered, lastDeliveredMessage, SENDING } from '@/lib/inbox/store'

describe('lý do chuyển người', () => {
  it('reasonLabel đổi mã sang chữ, giữ nguyên lý do tự do', () => {
    expect(reasonLabel('khong_co_chu')).toBe('khách gửi ảnh hoặc sticker')
    expect(reasonLabel('outside_window')).toBe('quá thời gian Meta cho phép trả lời')
    expect(reasonLabel('khach_nhan_them')).toBe('khách nhắn thêm khi bot đang trả lời')
    expect(reasonLabel('binh_luan_tiep')).toBe('khách bình luận tiếp sau khi bot đã trả lời')
    expect(reasonLabel('nhan_rieng_loi')).toBe('nhắn riêng cho khách bị lỗi')
    expect(reasonLabel('Khách khiếu nại bảo hành')).toBe('Khách khiếu nại bảo hành')
    expect(reasonLabel('constructor')).toBe('constructor')
  })

  it('notifyText dùng chữ đã đổi', () => {
    const t = notifyText({ channelLabel: 'Messenger', name: null, text: 'x', reason: reasonLabel('temporary'), url: 'u' })
    expect(t).toContain('Lý do: Zernio lỗi tạm thời.')
  })
})

describe('tin khách chưa được trả lời', () => {
  const m = (sender: 'customer' | 'bot' | 'staff_inbox' | 'staff_app', error: string | null = null) => ({ sender, error })

  it('bỏ qua tin gửi lỗi khi tìm tin cuối', () => {
    expect(isUnanswered([m('customer')])).toBe(true)
    expect(isUnanswered([m('customer'), m('bot', 'Zernio send: HTTP 503')])).toBe(true)
    expect(isUnanswered([m('customer'), m('bot')])).toBe(false)
    expect(isUnanswered([m('customer'), m('staff_app')])).toBe(false)
    expect(isUnanswered([m('bot', 'lỗi')])).toBe(false)
    expect(isUnanswered([])).toBe(false)
    expect(lastDeliveredMessage([m('customer'), m('bot', '')])).toEqual(m('bot', ''))
  })

  it('tin đang gửi chưa tính là đã tới khách', () => {
    expect(SENDING).toBe('đang gửi')
    expect(isSending(m('bot', SENDING))).toBe(true)
    expect(isSending(m('bot', 'Zernio send: HTTP 503'))).toBe(false)
    expect(isSending(m('bot'))).toBe(false)
    expect(isUnanswered([m('customer'), m('bot', SENDING)])).toBe(true)
  })
})
