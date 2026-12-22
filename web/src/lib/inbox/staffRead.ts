import type { Payload, Where } from 'payload'

import type { Conversation, InboxMessage } from '@/payload-types'

import { isSending, latestCustomerMessage, PRIVATE_USED_ELSEWHERE, privateReplyUsed, recentMessages } from './store'
import { HUMAN_AGENT_WINDOW_MS, MESSENGER_WINDOW_MS, privateReplyOpen } from './time'
import type { Channel, ConvStatus, Sender } from './types'

const PAGE_SIZE = 30 as const
const SENDING_SHOWN_MS = 2 * 60_000
const CHANNELS: readonly Channel[] = ['messenger', 'comment', 'web']
const STATUSES: readonly ConvStatus[] = ['bot', 'waiting', 'done']

export type InboxQuery = { channel: Channel | null; status: ConvStatus | null; page: number }

const first = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v)

/** Tham số 'kenh', 'trang-thai', 'trang'. Giá trị lạ bị bỏ qua, trang sai về 1. */
export function parseInboxQuery(sp: Record<string, string | string[] | undefined>): InboxQuery {
  const channel = first(sp.kenh)
  const status = first(sp['trang-thai'])
  const page = Number(first(sp.trang))
  return {
    channel: CHANNELS.find((c) => c === channel) ?? null,
    status: STATUSES.find((s) => s === status) ?? null,
    page: Number.isInteger(page) && page >= 1 && page <= 100_000 ? page : 1,
  }
}

export type InboxRow = {
  id: number
  channel: Channel
  customerName: string | null
  status: ConvStatus
  lastText: string | null
  lastSender: Sender | null
  lastAt: string
}

const SORT = ['-lastMessageAt', '-id']

/**
 * Tin cuối để hiện trong danh sách, theo giờ gửi. Bỏ dòng bot chưa có chữ: chỗ giữ của chat web lúc bot đang soạn
 * (webChat.ts) chưa phải câu trả lời, không được hiện thành "Bot: (ảnh hoặc tệp đính kèm)".
 */
async function lastShown(payload: Payload, conversation: number): Promise<InboxMessage | undefined> {
  const res = await payload.find({
    collection: 'inbox-messages',
    overrideAccess: true,
    where: { and: [{ conversation: { equals: conversation } }, { or: [{ sender: { not_equals: 'bot' } }, { text: { exists: true } }] }] },
    sort: ['-sentAt', '-id'],
    limit: 1,
    pagination: false,
    depth: 0,
  })
  return res.docs[0]
}

async function toRow(payload: Payload, c: Conversation): Promise<InboxRow> {
  const last = await lastShown(payload, c.id)
  return {
    id: c.id,
    channel: c.channel,
    customerName: c.customerName ?? null,
    status: c.status ?? 'bot',
    lastText: last?.text ?? null,
    lastSender: last?.sender ?? null,
    lastAt: c.lastMessageAt ?? c.createdAt,
  }
}

/** `waiting` trước, rồi `lastMessageAt` mới trước. 30 hội thoại một trang. */
export async function loadInboxList(
  payload: Payload,
  q: InboxQuery,
): Promise<{ rows: InboxRow[]; total: number; page: number; pageSize: 30 }> {
  const base: Where[] = q.channel ? [{ channel: { equals: q.channel } }] : []
  const waitingWhere: Where | null =
    q.status === null || q.status === 'waiting' ? { and: [...base, { status: { equals: 'waiting' } }] } : null
  const restWhere: Where | null =
    q.status === 'waiting'
      ? null
      : { and: [...base, q.status ? { status: { equals: q.status } } : { status: { not_equals: 'waiting' } }] }

  const offset = (q.page - 1) * PAGE_SIZE
  const find = (where: Where, skip: number, take: number) =>
    payload
      .find({ collection: 'conversations', overrideAccess: true, where, sort: SORT, limit: skip + take, depth: 0 })
      .then((r) => ({ docs: r.docs.slice(skip), total: r.totalDocs }))

  const waitingCount = waitingWhere ? (await payload.count({ collection: 'conversations', overrideAccess: true, where: waitingWhere })).totalDocs : 0
  const waitingPart = waitingWhere && offset < waitingCount ? await find(waitingWhere, offset, PAGE_SIZE) : null
  const need = PAGE_SIZE - (waitingPart?.docs.length ?? 0)
  const restPart = restWhere && need > 0 ? await find(restWhere, Math.max(0, offset - waitingCount), need) : null
  const restTotal = restWhere
    ? (restPart?.total ?? (await payload.count({ collection: 'conversations', overrideAccess: true, where: restWhere })).totalDocs)
    : 0

  const docs = [...(waitingPart?.docs ?? []), ...(restPart?.docs ?? [])].slice(0, PAGE_SIZE)
  return { rows: await Promise.all(docs.map((c) => toRow(payload, c))), total: waitingCount + restTotal, page: q.page, pageSize: PAGE_SIZE }
}

export type ReplyMode = { allowed: boolean; humanAgent: boolean; endsAt: string | null }

export type InboxThread = {
  id: number
  channel: Channel
  customerName: string | null
  status: ConvStatus
  handoffReason: string | null
  botPausedUntil: string | null
  post: { content: string | null; permalink: string | null } | null
  messages: {
    id: number
    sender: Sender
    text: string | null
    hasAttachment: boolean
    sentAt: string
    error: string | null
    /** Bot đang gửi (dưới 2 phút). Quá 2 phút mà chưa xong thì tiến trình đã chết giữa chừng: hiện như gửi lỗi. */
    sending: boolean
    /** Tin nhắn riêng cho người bình luận. */
    isPrivate: boolean
    /** Tin nhắn riêng không gửi vì Facebook báo bình luận đã được nhắn riêng ở nơi khác. */
    usedElsewhere: boolean
  }[]
  reply: { message: ReplyMode; publicComment: boolean; privateComment: boolean }
}

/** Cửa sổ trả lời Messenger tính từ tin khách cuối (dùng chung với `staffReply`). */
export function messageReplyMode(
  c: Pick<Conversation, 'channel' | 'lastInboundAt'>,
  now: Date,
  humanAgent: boolean,
): ReplyMode {
  if (c.channel !== 'messenger' || !c.lastInboundAt) return { allowed: false, humanAgent: false, endsAt: null }
  const at = new Date(c.lastInboundAt).getTime()
  if (now.getTime() <= at + MESSENGER_WINDOW_MS) {
    return { allowed: true, humanAgent: false, endsAt: new Date(at + MESSENGER_WINDOW_MS).toISOString() }
  }
  if (humanAgent && now.getTime() <= at + HUMAN_AGENT_WINDOW_MS) {
    return { allowed: true, humanAgent: true, endsAt: new Date(at + HUMAN_AGENT_WINDOW_MS).toISOString() }
  }
  return { allowed: false, humanAgent: false, endsAt: null }
}

export async function loadThread(payload: Payload, id: number, now: Date, humanAgent: boolean): Promise<InboxThread | null> {
  const c = await payload.findByID({ collection: 'conversations', id, overrideAccess: true, depth: 0 }).catch(() => null)
  if (!c) return null
  const messages = await recentMessages(payload, id, 100, 'sentAt')
  const hasPost = c.post?.content || c.post?.permalink
  // Trả lời và nhắn riêng đều nhắm vào bình luận khách cuối.
  const comment = c.channel === 'comment' ? await latestCustomerMessage(payload, id) : undefined
  return {
    id: c.id,
    channel: c.channel,
    customerName: c.customerName ?? null,
    status: c.status ?? 'bot',
    handoffReason: c.handoffReason ?? null,
    botPausedUntil: c.botPausedUntil ?? null,
    post: hasPost ? { content: c.post?.content ?? null, permalink: c.post?.permalink ?? null } : null,
    messages: messages.map((m) => ({
      id: m.id,
      sender: m.sender,
      text: m.text ?? null,
      hasAttachment: !!m.hasAttachment,
      sentAt: m.sentAt,
      error: m.error ?? null,
      sending: isSending(m) && now.getTime() - new Date(m.sentAt).getTime() < SENDING_SHOWN_MS,
      isPrivate: !!m.isPrivate,
      usedElsewhere: m.error === PRIVATE_USED_ELSEWHERE,
    })),
    reply: {
      message: messageReplyMode(c, now, humanAgent),
      publicComment: !!comment?.externalId,
      privateComment:
        !!comment?.externalId && privateReplyOpen(await privateReplyUsed(payload, id, comment.externalId), new Date(comment.sentAt), now),
    },
  }
}
