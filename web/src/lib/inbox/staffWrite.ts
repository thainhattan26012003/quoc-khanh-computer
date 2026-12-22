import type { Payload } from 'payload'

import { messageReplyMode } from './staffRead'
import { SocialApiError, type SocialApi } from './social/types'
import { addMessage, pauseBotUntil } from './store'
import { PAUSE_MS } from './time'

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
  // Task 11 mở kênh `comment` cho 'public' và 'private'.
  if (!conv || conv.channel !== 'messenger' || input.kind !== 'message') return { ok: false, error: 'not_allowed' }
  const mode = messageReplyMode(conv, deps.now, deps.humanAgent)
  if (!mode.allowed) return { ok: false, error: 'outside_window' }

  let messageExternalId: string
  try {
    ;({ messageExternalId } = await deps.social.sendMessage({
      conversationExternalId: conv.externalId,
      text: input.text,
      idempotencyKey: `staff:${id}:${input.clientKey}`,
      ...(mode.humanAgent ? { humanAgent: true } : {}),
    }))
  } catch (err) {
    if (err instanceof SocialApiError) return { ok: false, error: err.kind === 'not_configured' ? 'other' : err.kind }
    throw err
  }

  await addMessage(payload, {
    conversation: id,
    sender: 'staff_inbox',
    text: input.text,
    sentAt: deps.now,
    externalId: messageExternalId,
    staffUser: userId,
  })
  await payload.update({ collection: 'conversations', id, overrideAccess: true, data: { status: 'bot' } })
  await pauseBotUntil(payload, id, new Date(deps.now.getTime() + PAUSE_MS))
  return { ok: true }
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
