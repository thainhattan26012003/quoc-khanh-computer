import { sql } from '@payloadcms/db-postgres/drizzle'
import type { Payload } from 'payload'

import { dbOf } from '@/lib/inventory/ledger'
import type { Conversation, InboxMessage } from '@/payload-types'

import { convKey, type Channel, type Sender } from './types'

const findByKey = async (payload: Payload, key: string): Promise<Conversation | undefined> =>
  (await payload.find({ collection: 'conversations', overrideAccess: true, where: { key: { equals: key } }, limit: 1, depth: 0 }))
    .docs[0]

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

const findByExternalId = async (payload: Payload, externalId: string) =>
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
    staffUser?: number | null
    error?: string | null
  },
): Promise<InboxMessage | 'duplicate'> {
  if (i.externalId && (await findByExternalId(payload, i.externalId))) return 'duplicate'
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
        staffUser: i.staffUser ?? null,
        error: i.error ?? null,
        sentAt: i.sentAt.toISOString(),
      },
    })
  } catch (err) {
    if (i.externalId && (await findByExternalId(payload, i.externalId))) return 'duplicate'
    throw err
  }
  const at = i.sentAt.toISOString()
  await payload.update({
    collection: 'conversations',
    id: i.conversation,
    overrideAccess: true,
    data: i.sender === 'customer' ? { lastMessageAt: at, lastInboundAt: at } : { lastMessageAt: at },
  })
  return msg
}

/** `limit` tin gần nhất, cũ trước, mới sau. */
export async function recentMessages(payload: Payload, conversation: number, limit: number): Promise<InboxMessage[]> {
  const res = await payload.find({
    collection: 'inbox-messages',
    overrideAccess: true,
    where: { conversation: { equals: conversation } },
    sort: ['-sentAt', '-id'],
    limit,
    depth: 0,
  })
  return res.docs.reverse()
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
