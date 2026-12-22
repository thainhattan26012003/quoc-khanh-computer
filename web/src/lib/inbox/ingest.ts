import type { Payload } from 'payload'

import type { InboxEvent } from './social/types'
import { addMessage, findOrCreateConversation, hasMessage, pauseBotUntil } from './store'
import { PAUSE_MS } from './time'

export type IngestResult = { conversationId: number; runBot: boolean } | { skipped: 'duplicate' | 'own_echo' | 'ignored' }

/** Ghi một sự kiện Zernio vào hộp thư. Việc trả lời (bot) do bên gọi làm khi `runBot` là true. */
export async function ingestEvent(payload: Payload, ev: InboxEvent, now: Date): Promise<IngestResult> {
  if (ev.type === 'comment') return { skipped: 'ignored' }

  if (ev.type === 'message_out' && ev.sentVia === 'api') return { skipped: 'own_echo' }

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

  if (conv.status !== 'bot') await payload.update({ collection: 'conversations', id: conv.id, overrideAccess: true, data: { status: 'bot' } })
  await pauseBotUntil(payload, conv.id, new Date(now.getTime() + PAUSE_MS))
  const added = await addMessage(payload, {
    conversation: conv.id,
    sender: 'staff_app',
    text: ev.text,
    externalId: ev.messageExternalId,
    sentAt: ev.at,
  })
  if (added === 'duplicate') return { skipped: 'duplicate' }
  return { conversationId: conv.id, runBot: false }
}
