import type { Payload } from 'payload'

import type { Conversation } from '@/payload-types'

import { AWAY_MESSAGE } from './copy'
import type { InboxEvent } from './social/types'
import { addMessage, attachEcho, findConversationByExternalId, findOrCreateConversation, hasMessage, pauseBotUntil } from './store'
import { PAUSE_MS } from './time'

export type IngestResult = { conversationId: number; runBot: boolean } | { skipped: 'duplicate' | 'own_echo' | 'ignored' }

type CommentEvent = Extract<InboxEvent, { type: 'comment' }>

// Bình luận của trang trùng chữ với tin bot hay tin nhân viên lưu trong khoảng này là tin vọng của chính lần gửi đó.
const ECHO_MS = 120_000

/** Ghi một sự kiện Zernio vào hộp thư. Việc trả lời (bot) do bên gọi làm khi `runBot` là true. */
export async function ingestEvent(payload: Payload, ev: InboxEvent, now: Date): Promise<IngestResult> {
  if (ev.type === 'comment') return ingestComment(payload, ev, now)

  if (ev.type === 'message_out' && ev.sentVia === 'api') return { skipped: 'own_echo' }
  // Tin vắng mặt hẹn giờ của Meta (0 giờ đến 5 giờ, deploy.md mục 5b) cũng về như tin trang gửi: không phải bố trả lời,
  // không lưu (để tin khách đêm vẫn là chưa trả lời) và không tạm dừng bot.
  if (ev.type === 'message_out' && ev.text?.trim() === AWAY_MESSAGE) return { skipped: 'ignored' }

  const conv = await findOrCreateConversation(payload, {
    channel: 'messenger',
    externalId: ev.conversationExternalId,
    customerId: ev.customerId,
    customerName: ev.type === 'message_in' ? ev.customerName : null,
  })

  // Tin đã lưu thì sự kiện đã xử lý xong: không làm gì thêm. Chưa lưu thì làm việc phụ trước (idempotent), lưu tin sau cùng,
  // để gửi lại sau một lần hỏng giữa chừng vẫn làm nốt phần còn thiếu.
  if (await hasMessage(payload, ev.messageExternalId)) return { skipped: 'duplicate' }

  if (ev.type === 'message_in') {
    const data: { customerName?: string; status?: 'bot' } = {}
    if (ev.customerName && ev.customerName !== conv.customerName) data.customerName = ev.customerName
    if (conv.status === 'done') data.status = 'bot'
    if (Object.keys(data).length) await payload.update({ collection: 'conversations', id: conv.id, overrideAccess: true, data })
    const added = await addMessage(payload, {
      conversation: conv.id,
      sender: 'customer',
      text: ev.text,
      hasAttachment: ev.hasAttachment,
      externalId: ev.messageExternalId,
      authorId: ev.customerId,
      sentAt: ev.at,
    })
    if (added === 'duplicate') return { skipped: 'duplicate' }
    return { conversationId: conv.id, runBot: true }
  }

  return staffAppReply(payload, conv, { externalId: ev.messageExternalId, text: ev.text, at: ev.at }, now)
}

/**
 * Một chuỗi bình luận (bình luận gốc và các trả lời dưới nó) là một hội thoại kênh `comment`, mã là id bình luận gốc.
 * Cùng thứ tự với tin Messenger: kiểm trùng trước, việc phụ idempotent, lưu tin sau cùng.
 */
async function ingestComment(payload: Payload, ev: CommentEvent, now: Date): Promise<IngestResult> {
  if (await hasMessage(payload, ev.commentId)) return { skipped: 'duplicate' }

  if (ev.isOwner) {
    // Trang bình luận vào chuỗi chưa có trong hộp thư (thường là trang tự bình luận dưới bài): không có gì để theo dõi.
    const conv = await findConversationByExternalId(payload, 'comment', ev.rootCommentId)
    if (!conv) return { skipped: 'ignored' }
    // Bình luận không có `sentVia` như tin Messenger: nhận ra tin vọng của bot hay của Hộp thư bằng chữ và giờ.
    if (await attachEcho(payload, conv.id, ev.text, ev.commentId, new Date(now.getTime() - ECHO_MS))) return { skipped: 'own_echo' }
    return staffAppReply(payload, conv, { externalId: ev.commentId, text: ev.text || null, at: ev.at }, now)
  }

  const conv = await findOrCreateConversation(payload, {
    channel: 'comment',
    externalId: ev.rootCommentId,
    customerId: ev.authorId,
    customerName: ev.authorName,
    post: ev.post,
  })
  const data: { customerId?: string; customerName?: string; status?: 'bot' } = {}
  // Tên hội thoại là người viết bình luận gốc. Hội thoại tạo từ một bình luận trả lời (bình luận gốc về sau) thì sửa lại ở đây.
  if (ev.commentId === ev.rootCommentId) {
    if (ev.authorId !== conv.customerId) data.customerId = ev.authorId
    if (ev.authorName && ev.authorName !== conv.customerName) data.customerName = ev.authorName
  }
  if (conv.status === 'done') data.status = 'bot'
  if (Object.keys(data).length) await payload.update({ collection: 'conversations', id: conv.id, overrideAccess: true, data })
  const added = await addMessage(payload, {
    conversation: conv.id,
    sender: 'customer',
    text: ev.text || null,
    externalId: ev.commentId,
    authorId: ev.authorId,
    sentAt: ev.at,
  })
  if (added === 'duplicate') return { skipped: 'duplicate' }
  return { conversationId: conv.id, runBot: true }
}

/** Bố trả lời từ app Meta (tin nhắn hay bình luận): đưa hội thoại về bot, tạm dừng bot 12 giờ, lưu tin `staff_app`. */
async function staffAppReply(
  payload: Payload,
  conv: Conversation,
  m: { externalId: string; text: string | null; at: Date },
  now: Date,
): Promise<IngestResult> {
  if (conv.status !== 'bot') await payload.update({ collection: 'conversations', id: conv.id, overrideAccess: true, data: { status: 'bot' } })
  await pauseBotUntil(payload, conv.id, new Date(now.getTime() + PAUSE_MS))
  const added = await addMessage(payload, { conversation: conv.id, sender: 'staff_app', text: m.text, externalId: m.externalId, sentAt: m.at })
  if (added === 'duplicate') return { skipped: 'duplicate' }
  return { conversationId: conv.id, runBot: false }
}
