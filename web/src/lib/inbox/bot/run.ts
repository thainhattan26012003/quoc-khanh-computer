import { createHash } from 'node:crypto'

import type { Payload } from 'payload'

import { sendZaloBot } from '@/lib/notify/zaloBot'
import type { Conversation, InboxMessage } from '@/payload-types'

import { disclosure, HANDOFF_TEXT, notifyText, reasonLabel } from '../copy'
import { getSocialApi, SocialApiError, type SocialApi } from '../social'
import { addMessage, claimBotLock, lastDeliveredMessage, recentMessages, releaseBotLock, SENDING } from '../store'
import { isQuietHours, MESSENGER_WINDOW_MS } from '../time'

import { botModel, createMessageFn } from './client'
import { searchProductsForBot } from './products'
import { generateReply, type BotDecision, type BotTurn } from './reply'
import { loadShopInfo, type ShopInfo } from './shop'

export type RunOutcome = 'replied' | 'handed_off' | 'skipped' | 'paused' | 'quiet' | 'disabled' | 'nothing_new' | 'busy' | 'failed'
export type RunDeps = {
  social: SocialApi
  reply: (i: Parameters<typeof generateReply>[0]) => Promise<BotDecision>
  notify: (text: string) => Promise<{ ok: boolean }>
  now: () => Date
}

const LOCK_SECONDS = 60
const HISTORY = 30
// Câu giới thiệu "trợ lý tự động" nhắc lại khi khách chưa nhận tin bot nào trong 24 giờ.
const INTRO_MS = 24 * 3600_000

export function defaultRunDeps(payload: Payload): RunDeps {
  return {
    social: getSocialApi(),
    reply: (i) => generateReply(i, { createMessage: createMessageFn(), searchProducts: (q) => searchProductsForBot(payload, q), model: botModel() }),
    notify: sendZaloBot,
    now: () => new Date(),
  }
}

type Ctx = { payload: Payload; id: number; deps: RunDeps; shop: () => Promise<ShopInfo> }
// 'stale': tin khách mới tới trong lúc soạn, câu đã soạn bị bỏ để lượt sau trả lời một lần cho cả cụm.
type PassOutcome = RunOutcome | 'stale'

/**
 * Bot trả lời một hội thoại Messenger: kiểm công tắc, tạm dừng, giờ nghỉ, giữ khóa, soạn, đọc lại hội thoại rồi mới gửi.
 * Tin khách tới trong lúc lượt đầu giữ khóa (các lần gọi khác đã nhận 'busy') thì chạy thêm đúng một lượt.
 */
export async function runBot(payload: Payload, conversationId: number, deps: RunDeps): Promise<RunOutcome> {
  let shop: Promise<ShopInfo> | undefined
  const ctx: Ctx = { payload, id: conversationId, deps, shop: () => (shop ??= loadShopInfo(payload)) }
  const first = await pass(ctx, true)
  if (!first.rerun && first.outcome !== 'stale') return first.outcome
  // Lượt sau không được bỏ câu đã soạn (canRerun false) nên không bao giờ là 'stale'.
  const second = (await pass(ctx, false)).outcome as RunOutcome
  // Lượt đầu đã gửi hay đã báo bố mà lượt sau không làm gì thì kết quả là của lượt đầu.
  return acted(first.outcome) && !acted(second) ? first.outcome : second
}

const acted = (o: PassOutcome): o is 'replied' | 'handed_off' | 'failed' => o === 'replied' || o === 'handed_off' || o === 'failed'

async function pass(ctx: Ctx, canRerun: boolean): Promise<{ outcome: PassOutcome; rerun: boolean }> {
  const { payload, id, deps } = ctx
  const stop = (outcome: PassOutcome) => ({ outcome, rerun: false })

  const settings = await payload.findGlobal({ slug: 'site-settings', depth: 0, overrideAccess: true })
  if (settings.botEnabled === false) return stop('disabled')
  const conv = await findConversation(payload, id)
  // Bình luận thêm ở Task 10; chat trên web không đi qua hàm này.
  if (!conv || conv.channel !== 'messenger') return stop('skipped')
  const now = deps.now()
  if (isPaused(conv, now)) return stop('paused')
  if (isQuietHours(now)) return stop('quiet')
  if (!(await claimBotLock(payload, id, now, LOCK_SECONDS))) return stop('busy')

  let result: { outcome: PassOutcome; seenUpTo: number }
  try {
    result = await answer(ctx, conv, now, canRerun)
  } finally {
    await releaseBotLock(payload, id)
  }
  if (canRerun) {
    const rerun = result.outcome === 'stale' || !!(await latestUnseenCustomerMessage(payload, id, result.seenUpTo))
    return { outcome: result.outcome, rerun }
  }
  // Lượt cuối đã trả lời mà khách vẫn nhắn thêm (webhook của tin đó đã nhận 'busy', không còn lượt chạy lại): báo bố.
  // Chuyển người thì bố đã được báo cho hội thoại này rồi.
  if (result.outcome === 'replied') {
    const extra = await latestUnseenCustomerMessage(payload, id, result.seenUpTo)
    if (extra) await notifyOwner(ctx, conv, extra, 'khach_nhan_them', await ctx.shop())
  }
  return { outcome: result.outcome, rerun: false }
}

async function answer(ctx: Ctx, conv: Conversation, now: Date, canRerun: boolean): Promise<{ outcome: PassOutcome; seenUpTo: number }> {
  const { payload, id, deps } = ctx
  // Thứ tự lưu (id), không theo giờ gửi: giờ của tin khách là giờ Meta, có thể sớm hơn tin bot lưu trước nó.
  const history = await recentMessages(payload, id, HISTORY, 'arrival')
  const seenUpTo = history.reduce((max, m) => Math.max(max, m.id), 0)
  const done = (outcome: PassOutcome) => ({ outcome, seenUpTo })

  // Tin gửi lỗi chưa tới khách: không tính là đã trả lời, lần chạy sau trả lời lại đúng tin khách đó.
  const last = lastDeliveredMessage(history)
  if (!last || last.sender !== 'customer' || !inWindow(conv.lastInboundAt, now)) return done('nothing_new')

  const shop = await ctx.shop()
  const decision: BotDecision | null = last.text?.trim()
    ? await draft(ctx, { channel: 'messenger', turns: toTurns(history), shop })
    : { kind: 'handoff', reason: 'khong_co_chu' }

  // Bố trả lời (trong Hộp thư hay app Meta) hoặc nhận hội thoại trong lúc bot soạn: bỏ câu đã soạn, không gửi gì.
  const fresh = await findConversation(payload, id)
  const sendAt = deps.now()
  if (!fresh || isPaused(fresh, sendAt)) return done('paused')
  // Lượt đầu bỏ câu đã soạn khi có tin khách chưa đọc; lượt chạy lại (canRerun false) thì luôn gửi.
  const staleAfter = canRerun ? seenUpTo : null

  if (!decision) {
    if (staleAfter !== null && (await latestUnseenCustomerMessage(payload, id, staleAfter))) return done('stale')
    await handOff(ctx, fresh, last, 'loi_bot', shop)
    return done('failed')
  }
  // Messenger không có private_reply hay skip (toolsFor): nếu model trả về thì vẫn chuyển người, không bỏ rơi tin khách.
  const body = decision.kind === 'reply' ? decision.text : HANDOFF_TEXT
  const sent = await deliver(ctx, fresh, last, body, sendAt, shop, staleAfter)
  if (sent !== true) return done(sent)
  if (decision.kind === 'reply') return done('replied')
  await handOff(ctx, fresh, last, decision.kind === 'handoff' ? decision.reason : 'khac', shop)
  return done('handed_off')
}

/** Gọi bot soạn câu trả lời. Bot ném lỗi thì trả null để bên gọi chuyển người. */
async function draft(ctx: Ctx, input: Parameters<RunDeps['reply']>[0]): Promise<BotDecision | null> {
  try {
    return await ctx.deps.reply(input)
  } catch (err) {
    ctx.payload.logger.warn({ conversation: ctx.id, err: err instanceof Error ? err.message : 'unknown' }, 'hộp thư: bot soạn lỗi')
    return null
  }
}

/**
 * Gửi một tin bot, thêm câu giới thiệu nếu 24 giờ qua khách chưa nhận tin bot nào.
 * Lưu tin trước rồi mới gửi, để thứ tự lưu khớp với những gì bot đã đọc: tin khách lưu sau tin này là tin bot chưa thấy,
 * nên vẫn tính là chưa trả lời. `staleAfter` khác null: có tin khách lưu sau lần đọc lịch sử thì bỏ tin, trả 'stale'.
 * Lỗi gửi thì xử lý theo loại lỗi.
 */
async function deliver(
  ctx: Ctx,
  conv: Conversation,
  last: InboxMessage,
  body: string,
  now: Date,
  shop: ShopInfo,
  staleAfter: number | null,
): Promise<true | 'failed' | 'stale'> {
  const { payload, deps } = ctx
  const text = (await introducedRecently(payload, conv.id, now)) ? body : `${disclosure(shop.brandName)}\n${body}`
  const row = await addMessage(payload, { conversation: conv.id, sender: 'bot', text, sentAt: now, error: SENDING })
  if (row === 'duplicate') throw new Error('Tin bot không có externalId nên không thể trùng')
  const setRow = (data: { externalId?: string; error: string | null }) =>
    payload.update({ collection: 'inbox-messages', id: row.id, overrideAccess: true, data })
  const dropRow = () => payload.delete({ collection: 'inbox-messages', id: row.id, overrideAccess: true })

  // Khách nhắn thêm trong lúc soạn: bỏ câu đã soạn, lượt chạy lại (chỉ một) trả lời một lần cho cả cụm.
  if (staleAfter !== null && (await latestUnseenCustomerMessage(payload, conv.id, staleAfter))) {
    await dropRow()
    return 'stale'
  }
  let externalId: string
  try {
    externalId = (await deps.social.sendMessage({ conversationExternalId: conv.externalId, text, idempotencyKey: botSendKey(last.id, text) }))
      .messageExternalId
  } catch (err) {
    if (!(err instanceof SocialApiError)) {
      await dropRow()
      throw err
    }
    payload.logger.warn({ conversation: conv.id, kind: err.kind, status: err.status }, 'hộp thư: gửi tin bot lỗi')
    if (err.kind === 'temporary') {
      // Giữ trạng thái bot để lần chạy sau (tin mới hoặc cron 5 giờ) gửi lại, nhưng vẫn báo bố để khách không bị bỏ quên.
      await setRow({ error: err.message })
      await notifyOwner(ctx, conv, last, err.kind, shop)
    } else {
      await dropRow()
      await handOff(ctx, conv, last, err.kind, shop)
    }
    return 'failed'
  }
  await setRow({ externalId, error: null })
  return true
}

/**
 * Khóa chống gửi trùng: cùng tin khách và cùng chữ thì Zernio bỏ lần gửi lại. Có băm chữ vì Zernio trả 422
 * `idempotency_key_reused` khi cùng khóa mà khác nội dung (lần chạy lại sau lỗi tạm thời soạn ra câu khác).
 */
const botSendKey = (customerMessageId: number, text: string) =>
  `bot:${customerMessageId}:${createHash('sha256').update(text).digest('hex').slice(0, 12)}`

/** Chuyển hội thoại cho người (lưu mã lý do gốc) và báo bố. */
async function handOff(ctx: Ctx, conv: Conversation, last: InboxMessage, reason: string, shop: ShopInfo): Promise<void> {
  await ctx.payload.update({ collection: 'conversations', id: conv.id, overrideAccess: true, data: { status: 'waiting', handoffReason: reason } })
  await notifyOwner(ctx, conv, last, reason, shop)
}

/** Báo bố qua Zalo Bot, lý do bằng chữ tiếng Việt. Báo không được thì chỉ ghi log. */
async function notifyOwner(ctx: Ctx, conv: Conversation, last: InboxMessage, reason: string, shop: ShopInfo): Promise<void> {
  const { payload, deps } = ctx
  const text = notifyText({
    channelLabel: 'Messenger',
    name: conv.customerName ?? null,
    text: last.text?.trim() || (last.hasAttachment ? '(ảnh hoặc tệp đính kèm)' : '(không có chữ)'),
    reason: reasonLabel(reason),
    url: `${shop.siteUrl}/admin/hop-thu?id=${conv.id}`,
  })
  const res = await deps.notify(text).catch(() => ({ ok: false }))
  if (!res.ok) payload.logger.warn({ conversation: conv.id }, 'hộp thư: báo bố qua Zalo Bot không được')
}

const findConversation = (payload: Payload, id: number) =>
  payload.findByID({ collection: 'conversations', id, depth: 0, overrideAccess: true, disableErrors: true })

const isPaused = (c: Conversation, now: Date) => c.status !== 'bot' || (!!c.botPausedUntil && new Date(c.botPausedUntil).getTime() > now.getTime())

const inWindow = (lastInboundAt: string | null | undefined, now: Date) =>
  !!lastInboundAt && now.getTime() - new Date(lastInboundAt).getTime() < MESSENGER_WINDOW_MS

/** Tin gửi lỗi chưa tới khách: không đưa vào lịch sử gửi Claude. */
const toTurns = (history: InboxMessage[]): BotTurn[] =>
  history
    .filter((m) => !m.error)
    .map((m) => ({ role: m.sender === 'customer' ? 'customer' : 'shop', text: m.text ?? '' }))

/** Đã có tin bot gửi tới khách (không lỗi) trong 24 giờ qua. */
async function introducedRecently(payload: Payload, conversation: number, now: Date): Promise<boolean> {
  const res = await payload.find({
    collection: 'inbox-messages',
    overrideAccess: true,
    where: {
      conversation: { equals: conversation },
      sender: { equals: 'bot' },
      error: { exists: false },
      sentAt: { greater_than: new Date(now.getTime() - INTRO_MS).toISOString() },
    },
    limit: 1,
    pagination: false,
    depth: 0,
  })
  return res.docs.length > 0
}

/** Tin khách mới nhất được lưu sau lần đọc lịch sử (id lớn hơn mọi tin đã đọc, kể cả tin lưu sau tin bot vừa gửi). */
async function latestUnseenCustomerMessage(payload: Payload, conversation: number, seenUpTo: number): Promise<InboxMessage | undefined> {
  const res = await payload.find({
    collection: 'inbox-messages',
    overrideAccess: true,
    where: { conversation: { equals: conversation }, sender: { equals: 'customer' }, id: { greater_than: seenUpTo } },
    sort: '-id',
    limit: 1,
    pagination: false,
    depth: 0,
  })
  return res.docs[0]
}
