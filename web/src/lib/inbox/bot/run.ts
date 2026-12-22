import { createHash } from 'node:crypto'

import type { Payload } from 'payload'

import { sendZaloBot } from '@/lib/notify/zaloBot'
import type { Conversation, InboxMessage } from '@/payload-types'

import { CHANNEL_LABEL, disclosure, HANDOFF_TEXT, notifyText, reasonLabel } from '../copy'
import { getSocialApi, SocialApiError, type SocialApi } from '../social'
import {
  addMessage,
  claimBotLock,
  findMessageByExternalId,
  lastDeliveredMessage,
  latestCustomerMessage,
  PRIVATE_USED_ELSEWHERE,
  privateReplyUsed,
  recentMessages,
  releaseBotLock,
  SENDING,
} from '../store'
import { isQuietHours, MESSENGER_WINDOW_MS, privateReplyOpen } from '../time'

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

// Một lượt có thể tới 4 lần gọi model (20 giây mỗi lần, chỉ bắt đầu lần mới trước giây 15) cộng gửi Zernio (10 giây mỗi
// lần, nhắn riêng là lần thứ hai): khóa phải dài hơn lượt dài nhất để lần gọi khác không chen vào giữa.
const LOCK_SECONDS = 120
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
 * Bot trả lời một hội thoại Messenger hay một chuỗi bình luận: kiểm công tắc, tạm dừng, giờ nghỉ, giữ khóa, soạn, đọc lại hội thoại rồi mới gửi.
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
  // Chat trên web không đi qua hàm này.
  if (!conv || (conv.channel !== 'messenger' && conv.channel !== 'comment')) return stop('skipped')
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
    const rerun = result.outcome === 'stale' || !!(await latestCustomerMessage(payload, id, result.seenUpTo))
    return { outcome: result.outcome, rerun }
  }
  // Lượt cuối đã trả lời mà khách vẫn nhắn thêm (webhook của tin đó đã nhận 'busy', không còn lượt chạy lại): báo bố.
  // Chuyển người thì bố đã được báo cho hội thoại này rồi.
  if (result.outcome === 'replied') {
    const extra = await latestCustomerMessage(payload, id, result.seenUpTo)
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

  const comment = conv.channel === 'comment'

  // Tin gửi lỗi chưa tới khách: không tính là đã trả lời, lần chạy sau trả lời lại đúng tin khách đó.
  const last = lastDeliveredMessage(history)
  if (!last || last.sender !== 'customer') return done('nothing_new')
  // Tin cuối phía cửa hàng đã tới khách là của người (Hộp thư hay app Meta): bot nhận lại từ người, phải giới thiệu lại.
  const lastReply = lastDeliveredReply(history)
  const afterHuman = lastReply?.sender === 'staff_inbox' || lastReply?.sender === 'staff_app'
  // Bình luận không có cửa sổ 24 giờ.
  if (!comment && !inWindow(conv.lastInboundAt, now)) return done('nothing_new')

  const shop = await ctx.shop()
  // Mỗi người chỉ được bot trả lời một lần trong một chuỗi, để bot không cãi qua lại. Người đó bình luận tiếp thì chuyển bố
  // (báo một lần, hội thoại thành chờ người), không để hội thoại nằm im ở bot mà cron 5 giờ sáng cứ nhặt lại.
  if (comment && (await botAnswered(payload, id, last.authorId))) {
    await handOff(ctx, conv, last, 'binh_luan_tiep', shop)
    return done('handed_off')
  }
  const decision: BotDecision | null = last.text?.trim()
    ? await draft(ctx, { channel: conv.channel, turns: toTurns(history), shop, ...(comment ? { post: { content: conv.post?.content ?? null } } : {}) })
    : comment
      ? { kind: 'skip' }
      : { kind: 'handoff', reason: 'khong_co_chu' }

  // Bố trả lời (trong Hộp thư hay app Meta) hoặc nhận hội thoại trong lúc bot soạn: bỏ câu đã soạn, không gửi gì.
  const fresh = await findConversation(payload, id)
  const sendAt = deps.now()
  if (!fresh || isPaused(fresh, sendAt)) return done('paused')
  // Lượt đầu bỏ câu đã soạn khi có tin khách chưa đọc; lượt chạy lại (canRerun false) thì luôn gửi.
  const staleAfter = canRerun ? seenUpTo : null

  if (!decision) {
    if (staleAfter !== null && (await latestCustomerMessage(payload, id, staleAfter))) return done('stale')
    await handOff(ctx, fresh, last, 'loi_bot', shop)
    return done('failed')
  }
  const act = comment ? actOnComment : actOnMessage
  return done(await act(ctx, fresh, { last, decision, now: sendAt, shop, staleAfter, afterHuman }))
}

/** Một lượt trả lời đã soạn xong: `afterHuman` là tin cuối phía cửa hàng (đã tới khách) do người gửi. */
type Turn = { last: InboxMessage; decision: BotDecision; now: Date; shop: ShopInfo; staleAfter: number | null; afterHuman: boolean }
type Act = (ctx: Ctx, conv: Conversation, t: Turn) => Promise<PassOutcome>

/**
 * Messenger: có câu giới thiệu khi chưa có tin bot nào tới khách trong 24 giờ, và khi bot nhận lại từ người.
 * Chuyển người thì vẫn gửi `HANDOFF_TEXT` cho khách.
 */
const actOnMessage: Act = async (ctx, conv, { last, decision, now, shop, staleAfter, afterHuman }) => {
  // Messenger không có private_reply hay skip (toolsFor): nếu model trả về thì vẫn chuyển người, không bỏ rơi tin khách.
  const body = decision.kind === 'reply' ? decision.text : HANDOFF_TEXT
  const intro = afterHuman || !(await introducedRecently(ctx.payload, conv.id, now))
  const text = intro ? `${disclosure(shop.brandName)}\n${body}` : body
  const sent = await deliver(ctx, conv, last, 'message', text, now, shop, staleAfter)
  if (sent !== true) return sent
  if (decision.kind === 'reply') return 'replied'
  await handOff(ctx, conv, last, decision.kind === 'handoff' ? decision.reason : 'khac', shop)
  return 'handed_off'
}

/**
 * Bình luận: trả lời công khai bình luận khách cuối, không có câu giới thiệu. `private_reply` nhắn riêng thêm (có câu giới thiệu),
 * chỉ khi bình luận đó chưa được nhắn riêng và chưa quá 7 ngày: xét trước khi đăng câu công khai, vì câu công khai hứa một tin
 * nhắn riêng. Không nhắn riêng được thì không đăng gì, chuyển người. Khiếu nại thì không trả lời công khai, chuyển người.
 * `skip` thì đóng hội thoại.
 */
const actOnComment: Act = async (ctx, conv, { last, decision, now, shop, staleAfter }) => {
  const { payload } = ctx
  const blockedPrivate = decision.kind === 'private_reply' && !(await canReplyPrivately(payload, conv.id, last, now))
  if (decision.kind === 'handoff' || decision.kind === 'skip' || blockedPrivate) {
    // Không gửi gì nên không qua deliver: tự bỏ quyết định khi khách bình luận thêm trong lúc soạn, để lượt chạy lại xét cả cụm.
    if (staleAfter !== null && (await latestCustomerMessage(payload, conv.id, staleAfter))) return 'stale'
    if (decision.kind === 'skip') {
      await payload.update({ collection: 'conversations', id: conv.id, overrideAccess: true, data: { status: 'done' } })
      return 'skipped'
    }
    await handOff(ctx, conv, last, decision.kind === 'handoff' ? decision.reason : 'nhan_rieng_khong_duoc', shop)
    return 'handed_off'
  }

  // Bỏ khoảng trắng thừa như câu `reply` (generateReply đã cắt): bình luận vọng về được nhận ra bằng đúng chữ đã lưu.
  const publicText = decision.kind === 'reply' ? decision.text : decision.publicText.trim()
  const sent = await deliver(ctx, conv, last, 'comment', publicText, now, shop, staleAfter)
  if (sent !== true) return sent
  if (decision.kind !== 'private_reply') return 'replied'
  // Đã trả lời công khai: không còn bỏ câu vì tin mới (staleAfter null).
  const privately = await deliver(ctx, conv, last, 'private', `${disclosure(shop.brandName)}\n${decision.privateText}`, now, shop, null)
  if (privately !== true) return privately
  await payload.update({ collection: 'conversations', id: conv.id, overrideAccess: true, data: { privateReplySent: true } })
  return 'replied'
}

/** Còn nhắn riêng được người viết bình luận `comment`: bình luận chưa được nhắn riêng và chưa quá 7 ngày. */
async function canReplyPrivately(payload: Payload, conversation: number, comment: InboxMessage, now: Date): Promise<boolean> {
  if (!comment.externalId) return false
  return privateReplyOpen(await privateReplyUsed(payload, conversation, comment.externalId), new Date(comment.sentAt), now)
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

/** Đường gửi của một tin bot: tin Messenger, trả lời công khai bình luận khách, hay nhắn riêng người bình luận. */
type Via = 'message' | 'comment' | 'private'

/**
 * Gửi một tin bot với đúng chữ `text`.
 * Lưu tin trước rồi mới gửi, để thứ tự lưu khớp với những gì bot đã đọc: tin khách lưu sau tin này là tin bot chưa thấy,
 * nên vẫn tính là chưa trả lời. `staleAfter` khác null: có tin khách lưu sau lần đọc lịch sử thì bỏ tin, trả 'stale'.
 * Lỗi gửi thì xử lý theo loại lỗi. Trả `true` khi tin đã tới khách, hoặc khi nhắn riêng mà Facebook báo bình luận đã được
 * nhắn riêng (khách đã có tin riêng, không còn gì để gửi hay báo; tin giữ lại với `PRIVATE_USED_ELSEWHERE` làm dấu bình luận
 * đã hết lượt). Nhắn riêng lỗi kiểu khác thì chuyển bố, trả 'handed_off'.
 */
async function deliver(
  ctx: Ctx,
  conv: Conversation,
  last: InboxMessage,
  via: Via,
  text: string,
  now: Date,
  shop: ShopInfo,
  staleAfter: number | null,
): Promise<true | 'failed' | 'stale' | 'handed_off'> {
  const { payload, deps } = ctx
  // Tin bot dưới bình luận ghi người và bình luận nó trả lời: luật mỗi người một lần đọc `authorId` này.
  const thread = via === 'message' ? {} : { authorId: last.authorId ?? null, replyToExternalId: last.externalId ?? null, isPrivate: via === 'private' }
  const row = await addMessage(payload, { conversation: conv.id, sender: 'bot', text, sentAt: now, error: SENDING, ...thread })
  if (row === 'duplicate') throw new Error('Tin bot không có externalId nên không thể trùng')
  const setRow = (data: { externalId?: string; error: string | null }) =>
    payload.update({ collection: 'inbox-messages', id: row.id, overrideAccess: true, data })
  const dropRow = () => payload.delete({ collection: 'inbox-messages', id: row.id, overrideAccess: true })

  // Khách nhắn thêm trong lúc soạn: bỏ câu đã soạn, lượt chạy lại (chỉ một) trả lời một lần cho cả cụm.
  if (staleAfter !== null && (await latestCustomerMessage(payload, conv.id, staleAfter))) {
    await dropRow()
    return 'stale'
  }
  let externalId: string
  try {
    externalId = await send(deps.social, conv, last, via, text)
  } catch (err) {
    if (!(err instanceof SocialApiError)) {
      await dropRow()
      throw err
    }
    payload.logger.warn({ conversation: conv.id, via, kind: err.kind, status: err.status }, 'hộp thư: gửi tin bot lỗi')
    // Bình luận vọng về trong lúc chờ Zernio đã gắn mã vào tin này: tin đã lên Facebook dù lần gọi báo lỗi.
    const reread = await payload.findByID({ collection: 'inbox-messages', id: row.id, depth: 0, overrideAccess: true, disableErrors: true })
    if (reread?.externalId) {
      await setRow({ error: null })
      return true
    }
    if (via === 'private') {
      if (err.kind === 'private_reply_used') {
        // Bình luận đã được nhắn riêng (thường là bố nhắn trong app Meta): Facebook chỉ cho một tin, khách đã có tin đó.
        // Giữ tin với dấu riêng để Hộp thư và lần chạy sau biết bình luận này đã hết lượt nhắn riêng.
        await setRow({ error: PRIVATE_USED_ELSEWHERE })
        return true
      }
      // Câu công khai đã tới khách nên không lần chạy nào gửi lại tin riêng: giữ tin lỗi để bố thấy, chuyển bố,
      // tin báo nói rõ là tin nhắn riêng bị lỗi.
      await setRow({ error: err.message })
      await handOff(ctx, conv, last, err.kind, shop, 'nhan_rieng_loi')
      return 'handed_off'
    }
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
  try {
    await setRow({ externalId, error: null })
  } catch (err) {
    // Mã đã nằm ở tin khác (bình luận vọng về gắn vào một tin trước, rồi Zernio trả lại đúng mã cho lần gửi cùng khóa):
    // tin đó đã tới khách. Xóa lỗi còn ghi ở tin đó, bỏ tin giữ chỗ này.
    const holder = await findMessageByExternalId(payload, externalId)
    if (!holder || holder.id === row.id) throw err
    if (holder.error) await payload.update({ collection: 'inbox-messages', id: holder.id, overrideAccess: true, data: { error: null } })
    await dropRow()
  }
  return true
}

/** Gọi Zernio theo đường gửi, trả mã bên ngoài của tin vừa gửi. Trả lời và nhắn riêng đều nhắm vào bình luận khách cuối. */
async function send(social: SocialApi, conv: Conversation, last: InboxMessage, via: Via, text: string): Promise<string> {
  if (via === 'message') {
    const r = await social.sendMessage({ conversationExternalId: conv.externalId, text, idempotencyKey: botSendKey('bot', last.id, text) })
    return r.messageExternalId
  }
  const commentId = last.externalId
  if (!commentId) throw new Error('Bình luận của khách không có externalId')
  if (via === 'comment') return (await social.replyToComment({ commentId, text, idempotencyKey: botSendKey('bot', last.id, text) })).commentId
  return (await social.privateReply({ commentId, text, idempotencyKey: botSendKey('botp', last.id, text) })).messageExternalId
}

/**
 * Khóa chống gửi trùng: cùng tin khách và cùng chữ thì Zernio bỏ lần gửi lại. Có băm chữ vì Zernio trả 422
 * `idempotency_key_reused` khi cùng khóa mà khác nội dung (lần chạy lại sau lỗi tạm thời soạn ra câu khác).
 * Nhắn riêng dùng tiền tố riêng (`botp`) vì là endpoint khác với trả lời công khai của cùng bình luận.
 */
const botSendKey = (prefix: 'bot' | 'botp', customerMessageId: number, text: string) =>
  `${prefix}:${customerMessageId}:${createHash('sha256').update(text).digest('hex').slice(0, 12)}`

/** Chuyển hội thoại cho người (lưu mã lý do gốc) và báo bố, với `notifyReason` khi tin báo cần nói rõ hơn mã lý do. */
async function handOff(
  ctx: Ctx,
  conv: Conversation,
  last: InboxMessage,
  reason: string,
  shop: ShopInfo,
  notifyReason: string = reason,
): Promise<void> {
  await ctx.payload.update({ collection: 'conversations', id: conv.id, overrideAccess: true, data: { status: 'waiting', handoffReason: reason } })
  await notifyOwner(ctx, conv, last, notifyReason, shop)
}

/** Báo bố qua Zalo Bot, lý do bằng chữ tiếng Việt. Báo không được thì chỉ ghi log. */
async function notifyOwner(ctx: Ctx, conv: Conversation, last: InboxMessage, reason: string, shop: ShopInfo): Promise<void> {
  const { payload, deps } = ctx
  const text = notifyText({
    channelLabel: CHANNEL_LABEL[conv.channel],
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

/** Tin cuối phía cửa hàng (bot hay người) đã tới khách, theo thứ tự lưu. */
function lastDeliveredReply(history: readonly InboxMessage[]): InboxMessage | undefined {
  for (let i = history.length - 1; i >= 0; i--) if (history[i].sender !== 'customer' && !history[i].error) return history[i]
  return undefined
}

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

/** Bot đã trả lời người viết `authorId` trong chuỗi bình luận này. Tin gửi lỗi hay còn đang gửi chưa tới khách nên không tính. */
async function botAnswered(payload: Payload, conversation: number, authorId: string | null | undefined): Promise<boolean> {
  if (!authorId) return false
  const res = await payload.find({
    collection: 'inbox-messages',
    overrideAccess: true,
    where: { conversation: { equals: conversation }, sender: { equals: 'bot' }, authorId: { equals: authorId }, error: { exists: false } },
    limit: 1,
    pagination: false,
    depth: 0,
  })
  return res.docs.length > 0
}
