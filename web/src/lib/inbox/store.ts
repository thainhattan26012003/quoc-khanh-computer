import { sql } from '@payloadcms/db-postgres/drizzle'
import type { Payload } from 'payload'

import { dbOf } from '@/lib/inventory/ledger'
import type { Conversation, InboxMessage } from '@/payload-types'

import { convKey, type Channel, type Sender } from './types'

const findByKey = async (payload: Payload, key: string): Promise<Conversation | undefined> =>
  (await payload.find({ collection: 'conversations', overrideAccess: true, where: { key: { equals: key } }, limit: 1, depth: 0 }))
    .docs[0]

/** Hội thoại của một kênh theo mã bên ngoài, không tạo mới. */
export const findConversationByExternalId = (payload: Payload, channel: Channel, externalId: string) =>
  findByKey(payload, convKey(channel, externalId))

/** Tìm hội thoại theo key, chưa có thì tạo với trạng thái bot. Tạo lỗi (chạy đua) thì tìm lại một lần. */
export async function findOrCreateConversation(
  payload: Payload,
  i: {
    channel: Channel
    externalId: string
    customerId?: string | null
    customerName?: string | null
    post?: { platformPostId: string; content: string | null; permalink: string | null }
  },
): Promise<Conversation> {
  const key = convKey(i.channel, i.externalId)
  const found = await findByKey(payload, key)
  if (found) return found
  try {
    return await payload.create({
      collection: 'conversations',
      overrideAccess: true,
      data: {
        key,
        channel: i.channel,
        externalId: i.externalId,
        customerId: i.customerId ?? null,
        customerName: i.customerName ?? null,
        status: 'bot',
        ...(i.post ? { post: i.post } : {}),
      },
    })
  } catch (err) {
    const again = await findByKey(payload, key)
    if (again) return again
    throw err
  }
}

export const hasMessage = async (payload: Payload, externalId: string) => !!(await findMessageByExternalId(payload, externalId))

export const findMessageByExternalId = async (payload: Payload, externalId: string): Promise<InboxMessage | undefined> =>
  (await payload.find({ collection: 'inbox-messages', overrideAccess: true, where: { externalId: { equals: externalId } }, limit: 1, depth: 0 }))
    .docs[0]

/** Lưu một tin. Trùng `externalId` thì trả 'duplicate'. Cập nhật mốc tin cuối của hội thoại. */
export async function addMessage(
  payload: Payload,
  i: {
    conversation: number
    sender: Sender
    text: string | null
    sentAt: Date
    externalId?: string | null
    hasAttachment?: boolean
    authorId?: string | null
    replyToExternalId?: string | null
    isPrivate?: boolean
    staffUser?: number | null
    error?: string | null
  },
): Promise<InboxMessage | 'duplicate'> {
  if (i.externalId && (await findMessageByExternalId(payload, i.externalId))) return 'duplicate'
  let msg: InboxMessage
  try {
    msg = await payload.create({
      collection: 'inbox-messages',
      overrideAccess: true,
      data: {
        conversation: i.conversation,
        sender: i.sender,
        text: i.text,
        hasAttachment: i.hasAttachment ?? false,
        externalId: i.externalId ?? null,
        authorId: i.authorId ?? null,
        replyToExternalId: i.replyToExternalId ?? null,
        isPrivate: i.isPrivate ?? false,
        staffUser: i.staffUser ?? null,
        error: i.error ?? null,
        sentAt: i.sentAt.toISOString(),
      },
    })
  } catch (err) {
    if (i.externalId && (await findMessageByExternalId(payload, i.externalId))) return 'duplicate'
    throw err
  }
  await touchTimestamps(payload, i.conversation, i.sentAt, i.sender === 'customer')
  return msg
}

/**
 * `limit` tin gần nhất, cũ trước, mới sau. `'sentAt'` theo giờ gửi, để hiện cho người xem.
 * `'arrival'` theo thứ tự lưu (id), cho logic của bot: giờ gửi của tin khách là giờ Meta, có thể sớm hơn tin bot đã lưu trước nó.
 */
export async function recentMessages(
  payload: Payload,
  conversation: number,
  limit: number,
  order: 'sentAt' | 'arrival',
): Promise<InboxMessage[]> {
  const res = await payload.find({
    collection: 'inbox-messages',
    overrideAccess: true,
    where: { conversation: { equals: conversation } },
    sort: order === 'arrival' ? ['-id'] : ['-sentAt', '-id'],
    limit,
    depth: 0,
  })
  return res.docs.reverse()
}

type Counted = Pick<InboxMessage, 'sender' | 'error'>

/** Giá trị `error` của tin bot đã lưu nhưng chưa có xác nhận gửi: tính như chưa tới khách (chết giữa chừng thì lần sau gửi lại). */
export const SENDING = 'đang gửi'

export function isSending(m: Pick<InboxMessage, 'error'>): boolean {
  return m.error === SENDING
}

/**
 * Giá trị `error` của tin nhắn riêng không gửi được vì Facebook báo bình luận đã được nhắn riêng ở nơi khác (thường là app
 * Meta). Tin này chưa tới khách, nhưng là dấu bình luận đó đã hết lượt nhắn riêng (`privateReplyUsed`).
 */
export const PRIVATE_USED_ELSEWHERE = 'đã nhắn riêng ở nơi khác'

/**
 * Bình luận `commentId` đã hết lượt nhắn riêng (Meta cho một tin mỗi bình luận): có tin nhắn riêng của bot hay Hộp thư
 * nhắm vào nó đã tới khách, hoặc Facebook đã báo bình luận đó được nhắn riêng ở nơi khác. Tin còn đang gửi hay gửi lỗi
 * chưa tính: lần gửi sau gặp lỗi `private_reply_used` của Meta nếu thật ra đã tới.
 */
export async function privateReplyUsed(payload: Payload, conversation: number, commentId: string): Promise<boolean> {
  const res = await payload.find({
    collection: 'inbox-messages',
    overrideAccess: true,
    where: {
      and: [
        { conversation: { equals: conversation } },
        { replyToExternalId: { equals: commentId } },
        { isPrivate: { equals: true } },
        { sender: { in: ['bot', 'staff_inbox'] } },
        { or: [{ error: { exists: false } }, { error: { equals: PRIVATE_USED_ELSEWHERE } }] },
      ],
    },
    limit: 1,
    pagination: false,
    depth: 0,
  })
  return res.docs.length > 0
}

/**
 * Bình luận của chính trang vọng về: tìm tin `bot` hay `staff_inbox` trong hội thoại, cùng chữ, lưu từ `since` (giờ của tin,
 * cùng đồng hồ với bên gửi). Trả true khi bình luận là tin vọng của một tin như vậy.
 * Tin chưa có `externalId` thì gắn mã của bình luận vào. Tin còn đang gửi (`SENDING`) chỉ được gắn mã: bên gửi tự xóa dấu đang
 * gửi khi Zernio trả lời, và gắn lại cùng mã không lỗi. Tin gửi lỗi thì xóa luôn lỗi: bình luận vọng về là bằng chứng tin đã
 * lên Facebook, không được tính là chưa trả lời để gửi lại.
 * Chỉ có tin đã mang mã khác (mã Zernio trả khi gửi không cùng dạng với mã bình luận trong webhook): vẫn là tin vọng, không ghi gì.
 * Tin nhắn riêng không bao giờ vọng về thành bình luận nên không được xét.
 */
export async function attachEcho(payload: Payload, conversation: number, text: string, externalId: string, since: Date): Promise<boolean> {
  const rows = (
    await payload.find({
      collection: 'inbox-messages',
      overrideAccess: true,
      where: {
        and: [
          { conversation: { equals: conversation } },
          { sender: { in: ['bot', 'staff_inbox'] } },
          { text: { equals: text } },
          { sentAt: { greater_than_equal: since.toISOString() } },
          { or: [{ isPrivate: { equals: false } }, { isPrivate: { exists: false } }] },
        ],
      },
      sort: '-id',
      limit: 10,
      pagination: false,
      depth: 0,
    })
  ).docs
  if (!rows.length) return false
  const row = rows.find((r) => !r.externalId)
  if (!row) return true
  await payload.update({
    collection: 'inbox-messages',
    id: row.id,
    overrideAccess: true,
    data: isSending(row) ? { externalId } : { externalId, error: null },
  })
  return true
}

/** Tin cuối của danh sách theo thứ tự lưu (`recentMessages(..., 'arrival')`), bỏ qua tin gửi lỗi vì tin đó chưa tới khách. */
export function lastDeliveredMessage<T extends Counted>(messages: readonly T[]): T | undefined {
  for (let i = messages.length - 1; i >= 0; i--) if (!messages[i].error) return messages[i]
  return undefined
}

/** Tin khách chưa được trả lời: trong danh sách theo thứ tự lưu, tin cuối (bỏ qua tin gửi lỗi) là của khách. */
export function isUnanswered(messages: readonly Counted[]): boolean {
  return lastDeliveredMessage(messages)?.sender === 'customer'
}

/** Một câu SQL: chỉ một người giữ được khóa tới khi hết hạn. */
export async function claimBotLock(payload: Payload, conversation: number, now: Date, seconds: number): Promise<boolean> {
  const db = await dbOf({ payload })
  const until = new Date(now.getTime() + seconds * 1000).toISOString()
  const res = await db.execute(sql`
    UPDATE conversations SET bot_lock_until = ${until}
    WHERE id = ${conversation} AND (bot_lock_until IS NULL OR bot_lock_until < ${now.toISOString()})
    RETURNING id`)
  return res.rows.length > 0
}

export async function releaseBotLock(payload: Payload, conversation: number): Promise<void> {
  await payload.update({ collection: 'conversations', id: conversation, overrideAccess: true, data: { botLockUntil: null } })
}

/** Mốc tin cuối chỉ tiến, không lùi (tin đến trễ hay gửi lại không ghi đè mốc mới hơn). Một câu SQL nguyên tử. */
async function touchTimestamps(payload: Payload, conversation: number, at: Date, inbound: boolean): Promise<void> {
  const db = await dbOf({ payload })
  const t = at.toISOString()
  await db.execute(
    inbound
      ? sql`UPDATE conversations SET last_message_at = GREATEST(COALESCE(last_message_at, ${t}::timestamptz), ${t}::timestamptz),
            last_inbound_at = GREATEST(COALESCE(last_inbound_at, ${t}::timestamptz), ${t}::timestamptz) WHERE id = ${conversation}`
      : sql`UPDATE conversations SET last_message_at = GREATEST(COALESCE(last_message_at, ${t}::timestamptz), ${t}::timestamptz) WHERE id = ${conversation}`,
  )
}

/** Tạm dừng bot tới `until`, không bao giờ rút ngắn một lần tạm dừng đang có. */
export async function pauseBotUntil(payload: Payload, conversation: number, until: Date): Promise<void> {
  const db = await dbOf({ payload })
  const t = until.toISOString()
  await db.execute(
    sql`UPDATE conversations SET bot_paused_until = GREATEST(COALESCE(bot_paused_until, ${t}::timestamptz), ${t}::timestamptz) WHERE id = ${conversation}`,
  )
}

/** Tin khách mới nhất theo thứ tự lưu, chỉ xét tin có id lớn hơn `afterId` (mặc định mọi tin). Bình luận khách cuối chính là tin này. */
export async function latestCustomerMessage(payload: Payload, conversation: number, afterId = 0): Promise<InboxMessage | undefined> {
  const res = await payload.find({
    collection: 'inbox-messages',
    overrideAccess: true,
    where: { conversation: { equals: conversation }, sender: { equals: 'customer' }, id: { greater_than: afterId } },
    sort: '-id',
    limit: 1,
    pagination: false,
    depth: 0,
  })
  return res.docs[0]
}
