import type { Tone } from '@/components/staff/ui/StatusBadge'
import type { Channel, ConvStatus, Sender } from '@/lib/inbox/types'

// Chữ của màn Hộp thư, dùng chung cho danh sách (server) và luồng tin (client). Để ở file thường: hằng export từ file
// 'use client' chỉ là tham chiếu khi server import, không đọc được giá trị.

export const CHANNEL_LABEL: Record<Channel, string> = {
  messenger: 'Messenger',
  comment: 'Bình luận',
  web: 'Chat web',
}

export const STATUS_BADGE: Record<ConvStatus, { tone: Tone; label: string }> = {
  waiting: { tone: 'warn', label: 'Chờ người' },
  bot: { tone: 'info', label: 'Bot' },
  done: { tone: 'neutral', label: 'Xong' },
}

export const SENDER_LABEL: Record<Sender, string> = {
  customer: 'Khách',
  bot: 'Bot',
  staff_inbox: 'Bạn trả lời',
  staff_app: 'Trả lời từ app Meta',
}

/** Tin không có chữ mà có ảnh, sticker hay tệp (như lời báo bố trong bot/run.ts). */
export const ATTACHMENT_TEXT = '(ảnh hoặc tệp đính kèm)'

/** Khách chưa có tên (chat web, hay Meta không gửi tên). */
export const NO_NAME = 'Khách'
