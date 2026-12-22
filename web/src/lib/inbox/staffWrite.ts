import type { Payload } from 'payload'

import type { Conversation } from '@/payload-types'

import { messageReplyMode } from './staffRead'
import { SocialApiError, type SocialApi } from './social/types'
import { addMessage, latestCustomerMessage, pauseBotUntil, PRIVATE_USED_ELSEWHERE, privateReplyUsed } from './store'
import { PAUSE_MS, privateReplyOpen } from './time'

export type StaffReplyInput = { kind: 'message' | 'public' | 'private'; text: string; clientKey: string }
export type StaffReplyResult =
  | { ok: true }
  | { ok: false; error: 'not_allowed' | 'outside_window' | 'private_reply_used' | 'quota' | 'temporary' | 'other' }

export async function staffReply(
  payload: Payload,
  id: number,
  input: StaffReplyInput,
  userId: number,
  deps: { social: SocialApi; now: Date; humanAgent: boolean },
): Promise<StaffReplyResult> {
  const conv = await payload.findByID({ collection: 'conversations', id, overrideAccess: true, depth: 0 }).catch(() => null)
  if (!conv) return { ok: false, error: 'not_allowed' }
  const message = input.kind === 'message'
  if (message ? conv.channel !== 'messenger' : conv.channel !== 'comment') return { ok: false, error: 'not_allowed' }

  // Kênh bình luận: trả lời và nhắn riêng đều nhắm vào bình luận khách cuối.
  const target = message ? undefined : await latestCustomerMessage(payload, id)
  const commentId = target?.externalId
  if (!message && !commentId) return { ok: false, error: 'not_allowed' }
  const mode = messageReplyMode(conv, deps.now, deps.humanAgent)
  if (message && !mode.allowed) return { ok: false, error: 'outside_window' }
  // Nhắn riêng: một lần cho mỗi bình luận (bình luận đích, không phải cả chuỗi), trong 7 ngày.
  if (input.kind === 'private' && commentId && target) {
    if (await privateReplyUsed(payload, id, commentId)) return { ok: false, error: 'private_reply_used' }
    if (!privateReplyOpen(false, new Date(target.sentAt), deps.now)) return { ok: false, error: 'outside_window' }
  }

  let externalId: string
  try {
    externalId = await send(deps.social, { kind: input.kind, conv, commentId: commentId ?? '', text: input.text, key: input.clientKey, humanAgent: mode.humanAgent })
  } catch (err) {
    if (!(err instanceof SocialApiError)) throw err
    if (input.kind === 'private' && err.kind === 'private_reply_used') {
      // Meta đã cho nhắn riêng bình luận này rồi (thường là trong app Meta): lưu tin chưa gửi với dấu riêng để nút tắt
      // cho đúng bình luận này (privateReplyUsed), và nhân viên thấy tin của mình không đi.
      await addMessage(payload, {
        conversation: id,
        sender: 'staff_inbox',
        text: input.text,
        sentAt: deps.now,
        staffUser: userId,
        replyToExternalId: commentId,
        isPrivate: true,
        error: PRIVATE_USED_ELSEWHERE,
      })
      await payload.update({ collection: 'conversations', id, overrideAccess: true, data: { privateReplySent: true } })
    }
    return { ok: false, error: err.kind === 'not_configured' ? 'other' : err.kind }
  }

  await addMessage(payload, {
    conversation: id,
    sender: 'staff_inbox',
    text: input.text,
    sentAt: deps.now,
    externalId,
    staffUser: userId,
    ...(message ? {} : { replyToExternalId: commentId, isPrivate: input.kind === 'private' }),
  })
  await payload.update({
    collection: 'conversations',
    id,
    overrideAccess: true,
    data: { status: 'bot', ...(input.kind === 'private' ? { privateReplySent: true } : {}) },
  })
  await pauseBotUntil(payload, id, new Date(deps.now.getTime() + PAUSE_MS))
  return { ok: true }
}

/** Gọi Zernio theo loại câu trả lời, trả mã bên ngoài của tin vừa gửi. Khóa chống gửi trùng: xem `StaffReplyInput.clientKey`. */
async function send(
  social: SocialApi,
  o: { kind: StaffReplyInput['kind']; conv: Conversation; commentId: string; text: string; key: string; humanAgent: boolean },
): Promise<string> {
  const idempotencyKey = `${o.kind === 'private' ? 'staffp' : 'staff'}:${o.conv.id}:${o.key}`
  if (o.kind === 'message') {
    const r = await social.sendMessage({ conversationExternalId: o.conv.externalId, text: o.text, idempotencyKey, ...(o.humanAgent ? { humanAgent: true } : {}) })
    return r.messageExternalId
  }
  if (o.kind === 'public') return (await social.replyToComment({ commentId: o.commentId, text: o.text, idempotencyKey })).commentId
  // Lời của nhân viên, không có câu giới thiệu bot.
  return (await social.privateReply({ commentId: o.commentId, text: o.text, idempotencyKey })).messageExternalId
}

export async function setStatus(
  payload: Payload,
  id: number,
  action: 'to_bot' | 'take_over' | 'done',
  _now: Date,
): Promise<void> {
  const data =
    action === 'to_bot'
      ? { status: 'bot' as const, botPausedUntil: null, handoffReason: null }
      : { status: action === 'take_over' ? ('waiting' as const) : ('done' as const) }
  await payload.update({ collection: 'conversations', id, overrideAccess: true, data })
}
