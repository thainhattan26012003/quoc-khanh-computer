import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import type { BotDecision } from '@/lib/inbox/bot/reply'
import { runBot, type RunDeps } from '@/lib/inbox/bot/run'
import { loadShopInfo } from '@/lib/inbox/bot/shop'
import { disclosure } from '@/lib/inbox/copy'
import { ingestEvent } from '@/lib/inbox/ingest'
import { findUnanswered } from '@/lib/inbox/morning'
import { parseZernioEvent, SocialApiError, type InboxEvent, type SocialApi } from '@/lib/inbox/social'
import { loadThread } from '@/lib/inbox/staffRead'
import { staffReply } from '@/lib/inbox/staffWrite'
import { addMessage, PRIVATE_USED_ELSEWHERE, privateReplyUsed, SENDING } from '@/lib/inbox/store'
import { convKey } from '@/lib/inbox/types'
import config from '@/payload.config'

// 10 giờ sáng giờ Việt Nam.
const NOW = new Date('2026-12-22T03:00:00.000Z')
const later = (ms: number) => new Date(NOW.getTime() + ms)
const DAY = 24 * 3600_000

let payload: Payload
let brand: string
let savedBotEnabled: boolean | null | undefined
let userId: number
// Hội thoại file này tạo: xóa ở afterAll (tin trước, hội thoại sau), CSDL test dùng chung và không bị xóa giữa các lần chạy.
const made = new Set<number>()

const uid = () => crypto.randomUUID()
const fx = (n: string) => JSON.parse(readFileSync(resolve(__dirname, '../fixtures/zernio', n), 'utf8'))
const hash12 = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 12)

type CommentEvent = Extract<InboxEvent, { type: 'comment' }>
function fixture(name: string): CommentEvent {
  const ev = parseZernioEvent(fx(name))
  if (ev?.type !== 'comment') throw new Error(`${name} không phải bình luận`)
  return ev
}

/** Bình luận gốc của một khách mới, dưới một bài mới (nội dung bài lấy từ file mẫu). */
function customerComment(o: Partial<CommentEvent> = {}): CommentEvent {
  const ev = fixture('comment-received.json')
  const postId = `post_${uid()}`
  const commentId = `acc_fb_01:${postId}:cmt_${uid()}`
  return {
    ...ev,
    eventId: uid(),
    commentId,
    rootCommentId: commentId,
    post: { ...ev.post, platformPostId: postId },
    authorId: `psid_${uid()}`,
    at: later(-60_000),
    ...o,
  }
}

/** Bình luận khác trong chuỗi của `root`. */
const replyIn = (root: CommentEvent, o: Partial<CommentEvent> = {}): CommentEvent =>
  customerComment({ rootCommentId: root.rootCommentId, post: root.post, commentId: `acc_fb_01:${root.post.platformPostId}:cmt_${uid()}`, ...o })

/** Bình luận của chính trang trong chuỗi của `root`. */
function ownerComment(root: CommentEvent, o: Partial<CommentEvent> = {}): CommentEvent {
  const ev = fixture('comment-owner.json')
  return {
    ...ev,
    eventId: uid(),
    commentId: `acc_fb_01:${root.post.platformPostId}:cmt_${uid()}`,
    rootCommentId: root.rootCommentId,
    post: root.post,
    at: later(-30_000),
    ...o,
  }
}

async function ingest(ev: InboxEvent, now = NOW): Promise<number> {
  const r = await ingestEvent(payload, ev, now)
  if ('skipped' in r) throw new Error(`ingest bỏ qua: ${r.skipped}`)
  made.add(r.conversationId)
  return r.conversationId
}

function fakes(decisions: BotDecision[] = [{ kind: 'reply', text: 'Dạ RAM 8GB giá 450.000₫ ạ' }]) {
  const sendMessage = vi.fn<SocialApi['sendMessage']>(async () => ({ messageExternalId: `fake_${uid()}` }))
  const replyToComment = vi.fn<SocialApi['replyToComment']>(async () => ({ commentId: `acc_fb_01:fake:cmt_${uid()}` }))
  const privateReply = vi.fn<SocialApi['privateReply']>(async () => ({ messageExternalId: `fake_${uid()}` }))
  let n = 0
  const reply = vi.fn<RunDeps['reply']>(async () => decisions[Math.min(n++, decisions.length - 1)])
  const notify = vi.fn<RunDeps['notify']>(async () => ({ ok: true }))
  const deps: RunDeps = { social: { sendMessage, replyToComment, privateReply }, reply, notify, now: () => NOW }
  return { deps, sendMessage, replyToComment, privateReply, reply, notify }
}

const conv = (id: number) => payload.findByID({ collection: 'conversations', id, overrideAccess: true, depth: 0 })
const findConv = async (rootCommentId: string) =>
  (await payload.find({ collection: 'conversations', overrideAccess: true, where: { key: { equals: convKey('comment', rootCommentId) } }, depth: 0 }))
    .docs[0]
const msgs = async (id: number) =>
  (await payload.find({ collection: 'inbox-messages', overrideAccess: true, where: { conversation: { equals: id } }, sort: 'id', limit: 100, depth: 0 }))
    .docs
const bySender = async (id: number, sender: string) => (await msgs(id)).filter((m) => m.sender === sender)
const setBotEnabled = (v: boolean | null | undefined) => payload.updateGlobal({ slug: 'site-settings', data: { botEnabled: v }, overrideAccess: true })

describe('bình luận fanpage', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    savedBotEnabled = (await payload.findGlobal({ slug: 'site-settings', overrideAccess: true, depth: 0 })).botEnabled
    await setBotEnabled(true)
    brand = (await loadShopInfo(payload)).brandName
    userId = (await payload.create({ collection: 'users', data: { email: `inbox-cmt-${uid()}@test.local`, password: 'Passw0rd!x' }, overrideAccess: true })).id
  })

  afterAll(async () => {
    await setBotEnabled(savedBotEnabled)
    for (const id of made) {
      await payload.delete({ collection: 'inbox-messages', overrideAccess: true, where: { conversation: { equals: id } } })
      await payload.delete({ collection: 'conversations', id, overrideAccess: true })
    }
    if (userId) await payload.delete({ collection: 'users', id: userId, overrideAccess: true })
  })

  it('bình luận khách tạo hội thoại bình luận có bài đăng', async () => {
    const root = customerComment()
    const r = await ingestEvent(payload, root, NOW)
    expect(r).toEqual({ conversationId: expect.any(Number), runBot: true })
    if ('skipped' in r) throw new Error('unexpected')
    made.add(r.conversationId)

    const c = await conv(r.conversationId)
    expect(c.key).toBe(convKey('comment', root.rootCommentId))
    expect(c.channel).toBe('comment')
    expect(c.externalId).toBe(root.rootCommentId)
    expect(c.status).toBe('bot')
    expect(c.customerName).toBe('Khách Thử')
    expect(c.post).toMatchObject({ platformPostId: root.post.platformPostId, content: 'Khuyến mãi RAM tháng 12', permalink: 'https://facebook.com/fake/posts/77' })
    expect(new Date(c.lastInboundAt!).getTime()).toBe(root.at.getTime())
    const m = await msgs(c.id)
    expect(m).toHaveLength(1)
    expect(m[0]).toMatchObject({ sender: 'customer', text: 'Giá bao nhiêu vậy shop?', externalId: root.commentId, authorId: root.authorId })

    // Zernio gửi lại cùng sự kiện: không lưu trùng.
    expect(await ingestEvent(payload, root, NOW)).toEqual({ skipped: 'duplicate' })
    expect(await msgs(c.id)).toHaveLength(1)

    // Người khác trả lời trong chuỗi: cùng hội thoại, tên hội thoại vẫn là người viết bình luận gốc.
    const other = replyIn(root, { authorName: 'Người Khác', text: 'Mình cũng hỏi giá' })
    expect(await ingest(other)).toBe(c.id)
    const after = await conv(c.id)
    expect(after.customerName).toBe('Khách Thử')
    expect((await msgs(c.id)).map((x) => [x.sender, x.authorId])).toEqual([
      ['customer', root.authorId],
      ['customer', other.authorId],
    ])

    // Hội thoại đã xong mở lại khi khách bình luận thêm.
    await payload.update({ collection: 'conversations', id: c.id, overrideAccess: true, data: { status: 'done' } })
    await ingest(replyIn(root, { authorId: root.authorId, text: 'Còn hàng không shop?' }))
    expect((await conv(c.id)).status).toBe('bot')
  })

  it('trả lời của chính trang trùng chữ với tin bot thì là tin vọng', async () => {
    const root = customerComment()
    const id = await ingest(root)
    const f = fakes()
    const echo = ownerComment(root, { text: 'Dạ RAM 8GB giá 450.000₫ ạ', at: NOW })
    let during: unknown
    // Bình luận của trang vọng về trước khi Zernio trả lời lần gửi: tin bot còn đang gửi.
    f.replyToComment.mockImplementationOnce(async () => {
      during = await ingestEvent(payload, echo, NOW)
      return { commentId: echo.commentId }
    })
    expect(await runBot(payload, id, f.deps)).toBe('replied')
    expect(during).toEqual({ skipped: 'own_echo' })
    const bots = await bySender(id, 'bot')
    expect(bots).toHaveLength(1)
    expect(bots[0]).toMatchObject({ externalId: echo.commentId, error: null })
    expect(await bySender(id, 'staff_app')).toHaveLength(0)
    expect((await conv(id)).botPausedUntil).toBeFalsy()
    // Gửi lại sự kiện vọng: đã có tin mang mã đó.
    expect(await ingestEvent(payload, echo, NOW)).toEqual({ skipped: 'duplicate' })

    // Tin bot gửi lỗi tạm thời mà thật ra đã lên Facebook: bình luận vọng về gắn vào tin đó, tin thành đã gửi.
    const root2 = customerComment()
    const id2 = await ingest(root2)
    const g = fakes()
    g.replyToComment.mockRejectedValueOnce(new SocialApiError('temporary', null, null, 'Zernio: lỗi mạng hoặc hết giờ'))
    expect(await runBot(payload, id2, g.deps)).toBe('failed')
    const echo2 = ownerComment(root2, { text: 'Dạ RAM 8GB giá 450.000₫ ạ', at: later(5_000) })
    expect(await ingestEvent(payload, echo2, later(60_000))).toEqual({ skipped: 'own_echo' })
    const bots2 = await bySender(id2, 'bot')
    expect(bots2).toHaveLength(1)
    expect(bots2[0]).toMatchObject({ externalId: echo2.commentId, error: null })
    expect((await conv(id2)).botPausedUntil).toBeFalsy()

    // Trùng chữ nhưng tin bot đã quá 120 giây: là bố trả lời.
    const root3 = customerComment()
    const id3 = await ingest(root3)
    await addMessage(payload, { conversation: id3, sender: 'bot', text: 'Dạ còn ạ', sentAt: later(-121_000), error: SENDING })
    expect(await ingestEvent(payload, ownerComment(root3, { text: 'Dạ còn ạ' }), NOW)).toEqual({ conversationId: id3, runBot: false })
    expect(await bySender(id3, 'staff_app')).toHaveLength(1)
  })

  it('bình luận vọng về rồi Zernio báo lỗi tạm thời thì tin vẫn là đã gửi', async () => {
    const root = customerComment()
    const id = await ingest(root)
    const f = fakes()
    const echo = ownerComment(root, { text: 'Dạ RAM 8GB giá 450.000₫ ạ', at: NOW })
    let during: unknown
    // Facebook đã đăng câu trả lời (bình luận vọng về) nhưng lần gọi Zernio hết giờ.
    f.replyToComment.mockImplementationOnce(async () => {
      during = await ingestEvent(payload, echo, NOW)
      throw new SocialApiError('temporary', null, null, 'Zernio: lỗi mạng hoặc hết giờ')
    })
    expect(await runBot(payload, id, f.deps)).toBe('replied')
    expect(during).toEqual({ skipped: 'own_echo' })
    expect(f.notify).not.toHaveBeenCalled()
    const bots = await bySender(id, 'bot')
    expect(bots).toHaveLength(1)
    expect(bots[0]).toMatchObject({ externalId: echo.commentId, error: null })

    // Lần chạy sau: tin khách đã được trả lời, không đăng câu thứ hai.
    const g = fakes()
    expect(await runBot(payload, id, g.deps)).toBe('nothing_new')
    expect(g.replyToComment).not.toHaveBeenCalled()
    expect(await bySender(id, 'bot')).toHaveLength(1)
  })

  it('Zernio trả lại mã đã nằm ở tin trước thì coi như đã gửi, không lưu trùng', async () => {
    const root = customerComment()
    const id = await ingest(root)
    const published = `acc_fb_01:${root.post.platformPostId}:cmt_${uid()}`
    // Tin trước đã lên Facebook (có mã) mà còn ghi lỗi: lần chạy này soạn đúng chữ cũ, Zernio trả lại đúng mã cũ.
    await addMessage(payload, {
      conversation: id,
      sender: 'bot',
      text: 'Dạ RAM 8GB giá 450.000₫ ạ',
      sentAt: later(-30_000),
      externalId: published,
      authorId: root.authorId,
      replyToExternalId: root.commentId,
      error: 'Zernio: lỗi mạng hoặc hết giờ',
    })
    const f = fakes()
    f.replyToComment.mockResolvedValueOnce({ commentId: published })
    expect(await runBot(payload, id, f.deps)).toBe('replied')
    const bots = await bySender(id, 'bot')
    expect(bots).toHaveLength(1)
    expect(bots[0]).toMatchObject({ externalId: published, error: null })
    const g = fakes()
    expect(await runBot(payload, id, g.deps)).toBe('nothing_new')
    expect(g.replyToComment).not.toHaveBeenCalled()
  })

  it('bình luận vọng về mang mã khác mã Zernio trả khi gửi thì vẫn là tin vọng', async () => {
    const root = customerComment()
    const id = await ingest(root)
    const f = fakes()
    const replyId = `r_${uid()}`
    f.replyToComment.mockResolvedValueOnce({ commentId: replyId })
    expect(await runBot(payload, id, f.deps)).toBe('replied')
    const echo = ownerComment(root, { text: 'Dạ RAM 8GB giá 450.000₫ ạ', at: later(2_000) })
    expect(await ingestEvent(payload, echo, later(30_000))).toEqual({ skipped: 'own_echo' })
    expect(await bySender(id, 'staff_app')).toHaveLength(0)
    expect((await conv(id)).botPausedUntil).toBeFalsy()
    const bots = await bySender(id, 'bot')
    expect(bots).toHaveLength(1)
    expect(bots[0]).toMatchObject({ externalId: replyId, error: null })
    // Gửi lại sự kiện: vẫn là tin vọng, không ghi gì.
    expect(await ingestEvent(payload, echo, later(30_000))).toEqual({ skipped: 'own_echo' })
    expect(await bySender(id, 'staff_app')).toHaveLength(0)
  })

  it('trang trả lời từ Facebook thì tạm dừng bot', async () => {
    // Chuỗi chưa có trong hộp thư: bỏ qua, không tạo hội thoại.
    const lone = customerComment()
    expect(await ingestEvent(payload, ownerComment(lone), NOW)).toEqual({ skipped: 'ignored' })
    expect(await findConv(lone.rootCommentId)).toBeUndefined()

    const root = customerComment()
    const id = await ingest(root)
    const owner = ownerComment(root)
    expect(await ingestEvent(payload, owner, NOW)).toEqual({ conversationId: id, runBot: false })
    const c = await conv(id)
    expect(new Date(c.botPausedUntil!).getTime()).toBe(NOW.getTime() + 12 * 3600_000)
    const staff = await bySender(id, 'staff_app')
    expect(staff).toHaveLength(1)
    expect(staff[0]).toMatchObject({ text: 'Dạ 450.000₫ ạ.', externalId: owner.commentId })
    expect(await ingestEvent(payload, owner, NOW)).toEqual({ skipped: 'duplicate' })
    expect(await bySender(id, 'staff_app')).toHaveLength(1)

    const f = fakes()
    expect(await runBot(payload, id, f.deps)).toBe('paused')
    expect(f.reply).not.toHaveBeenCalled()
    expect(f.replyToComment).not.toHaveBeenCalled()
  })

  it('bot trả lời công khai một lần cho mỗi người', async () => {
    const root = customerComment()
    const id = await ingest(root)
    const f = fakes()
    expect(await runBot(payload, id, f.deps)).toBe('replied')
    expect(f.sendMessage).not.toHaveBeenCalled()
    expect(f.privateReply).not.toHaveBeenCalled()
    expect(f.replyToComment).toHaveBeenCalledTimes(1)
    const sent = f.replyToComment.mock.calls[0][0]
    const customer = (await bySender(id, 'customer'))[0]
    // Trả lời công khai không có câu giới thiệu.
    expect(sent).toEqual({ commentId: root.commentId, text: 'Dạ RAM 8GB giá 450.000₫ ạ', idempotencyKey: `bot:${customer.id}:${hash12('Dạ RAM 8GB giá 450.000₫ ạ')}` })
    const returned = await f.replyToComment.mock.results[0].value
    const bots = await bySender(id, 'bot')
    expect(bots).toHaveLength(1)
    expect(bots[0]).toMatchObject({
      text: 'Dạ RAM 8GB giá 450.000₫ ạ',
      externalId: returned.commentId,
      authorId: root.authorId,
      replyToExternalId: root.commentId,
      error: null,
    })
    const input = f.reply.mock.calls[0][0]
    expect(input.channel).toBe('comment')
    expect(input.post).toEqual({ content: 'Khuyến mãi RAM tháng 12' })
    expect(input.turns).toEqual([{ role: 'customer', text: 'Giá bao nhiêu vậy shop?' }])
    expect((await conv(id)).botLockUntil).toBeFalsy()

    // Cùng người bình luận tiếp trong chuỗi: bot không trả lời lần hai, chuyển cho bố một lần.
    // Giờ bình luận là một ngày xa ngẫu nhiên: cửa sổ 24 giờ của findUnanswered quanh giờ đó chỉ có hội thoại này.
    const far = new Date(Date.UTC(2032 + Math.floor(Math.random() * 58), Math.floor(Math.random() * 12), 1 + Math.floor(Math.random() * 28), 3))
    const nextMorning = new Date(far.getTime() + 60_000)
    await ingest(replyIn(root, { authorId: root.authorId, text: 'Rẻ hơn được không shop?', at: far }))
    expect(await findUnanswered(payload, nextMorning, 50)).toContain(id)
    const g = fakes()
    expect(await runBot(payload, id, g.deps)).toBe('handed_off')
    expect(g.reply).not.toHaveBeenCalled()
    expect(g.replyToComment).not.toHaveBeenCalled()
    expect(g.privateReply).not.toHaveBeenCalled()
    expect(await bySender(id, 'bot')).toHaveLength(1)
    const c = await conv(id)
    expect(c.status).toBe('waiting')
    expect(c.handoffReason).toBe('binh_luan_tiep')
    expect(c.botLockUntil).toBeFalsy()
    expect(g.notify).toHaveBeenCalledTimes(1)
    expect(g.notify.mock.calls[0][0]).toBe(
      `Hộp thư (Bình luận): Khách Thử cần người trả lời. Lý do: khách bình luận tiếp sau khi bot đã trả lời. Tin: "Rẻ hơn được không shop?". Mở: ${(await loadShopInfo(payload)).siteUrl}/admin/hop-thu?id=${id}`,
    )
    // Cron 5 giờ sáng không còn nhặt hội thoại này.
    expect(await findUnanswered(payload, nextMorning, 50)).not.toContain(id)

    // Người đó bình luận thêm nữa: hội thoại đang chờ người, không báo bố lần hai.
    await ingest(replyIn(root, { authorId: root.authorId, text: 'Shop ơi?', at: new Date(far.getTime() + 1000) }))
    const h = fakes()
    expect(await runBot(payload, id, h.deps)).toBe('paused')
    expect(h.notify).not.toHaveBeenCalled()
    expect(h.replyToComment).not.toHaveBeenCalled()
  })

  it('trả lời công khai lỗi tạm thời thì lần sau vẫn trả lời người đó', async () => {
    const root = customerComment()
    const id = await ingest(root)
    const f = fakes()
    f.replyToComment.mockRejectedValueOnce(new SocialApiError('temporary', 503, null, 'Zernio bận'))
    expect(await runBot(payload, id, f.deps)).toBe('failed')
    expect(f.notify).toHaveBeenCalledTimes(1)
    expect(f.notify.mock.calls[0][0]).toContain('Hộp thư (Bình luận): Khách Thử cần người trả lời. Lý do: Zernio lỗi tạm thời.')
    expect((await conv(id)).status).toBe('bot')

    // Tin lỗi chưa tới khách: không tính là bot đã trả lời người này.
    const g = fakes()
    expect(await runBot(payload, id, g.deps)).toBe('replied')
    expect(g.replyToComment).toHaveBeenCalledTimes(1)
    expect(g.replyToComment.mock.calls[0][0].commentId).toBe(root.commentId)
  })

  it('nhắn riêng một lần cho mỗi bình luận: người khác trong cùng chuỗi vẫn được nhắn riêng', async () => {
    const decision: BotDecision = { kind: 'private_reply', publicText: 'Dạ shop đã nhắn riêng anh/chị ạ', privateText: 'Cấu hình 15 triệu gồm ...' }
    const root = customerComment()
    const id = await ingest(root)
    const f = fakes([decision])
    expect(await runBot(payload, id, f.deps)).toBe('replied')
    expect(f.replyToComment).toHaveBeenCalledTimes(1)
    expect(f.replyToComment.mock.calls[0][0]).toMatchObject({ commentId: root.commentId, text: 'Dạ shop đã nhắn riêng anh/chị ạ' })
    expect(f.privateReply).toHaveBeenCalledTimes(1)
    const priv = f.privateReply.mock.calls[0][0]
    const customer = (await bySender(id, 'customer'))[0]
    const privText = disclosure(brand) + '\n' + 'Cấu hình 15 triệu gồm ...'
    expect(priv).toEqual({ commentId: root.commentId, text: privText, idempotencyKey: `botp:${customer.id}:${hash12(privText)}` })
    expect((await conv(id)).privateReplySent).toBe(true)
    const privateId = (await f.privateReply.mock.results[0].value).messageExternalId
    const bots = await bySender(id, 'bot')
    expect(bots.map((b) => [b.text, b.authorId, b.replyToExternalId, b.isPrivate, b.error])).toEqual([
      ['Dạ shop đã nhắn riêng anh/chị ạ', root.authorId, root.commentId, false, null],
      [privText, root.authorId, root.commentId, true, null],
    ])
    expect(bots[1].externalId).toBe(privateId)

    // Người khác bình luận trong cùng chuỗi, bot lại muốn nhắn riêng: bình luận của người đó chưa được nhắn riêng,
    // Meta cho mỗi bình luận một tin, nên được trả lời công khai và nhắn riêng.
    const other = replyIn(root, { authorName: 'Người Khác', text: 'Tư vấn mình cấu hình 20 triệu' })
    await ingest(other)
    const g = fakes([decision])
    expect(await runBot(payload, id, g.deps)).toBe('replied')
    expect(g.replyToComment).toHaveBeenCalledTimes(1)
    expect(g.replyToComment.mock.calls[0][0].commentId).toBe(other.commentId)
    expect(g.privateReply).toHaveBeenCalledTimes(1)
    expect(g.privateReply.mock.calls[0][0].commentId).toBe(other.commentId)
    const all = await bySender(id, 'bot')
    expect(all).toHaveLength(4)
    expect(all.slice(2).map((b) => [b.authorId, b.replyToExternalId, b.isPrivate, b.error])).toEqual([
      [other.authorId, other.commentId, false, null],
      [other.authorId, other.commentId, true, null],
    ])
    expect(g.notify).not.toHaveBeenCalled()
  })

  it('bình luận đã hết lượt nhắn riêng thì chuyển người, không đăng câu công khai hứa nhắn riêng', async () => {
    const decision: BotDecision = { kind: 'private_reply', publicText: 'Dạ shop đã nhắn riêng anh/chị ạ', privateText: 'Cấu hình 15 triệu gồm ...' }
    const root = customerComment()
    const id = await ingest(root)
    // Nhân viên bấm "Nhắn riêng" trong Hộp thư, Facebook báo bình luận đã được nhắn riêng ở nơi khác (app Meta).
    const s = fakes()
    s.privateReply.mockRejectedValueOnce(new SocialApiError('private_reply_used', 400, null, 'Zernio private: HTTP 400'))
    expect(await staffReply(payload, id, { kind: 'private', text: 'Em nhắn riêng ạ', clientKey: uid() }, userId, { social: s.deps.social, now: NOW, humanAgent: false })).toEqual({
      ok: false,
      error: 'private_reply_used',
    })
    // Tin chưa gửi được lưu với dấu riêng: tin khách vẫn là chưa trả lời, hội thoại còn ở bot.
    expect((await conv(id)).status).toBe('bot')

    const f = fakes([decision])
    expect(await runBot(payload, id, f.deps)).toBe('handed_off')
    expect(f.replyToComment).not.toHaveBeenCalled()
    expect(f.privateReply).not.toHaveBeenCalled()
    expect(await bySender(id, 'bot')).toHaveLength(0)
    const c = await conv(id)
    expect(c.status).toBe('waiting')
    expect(c.handoffReason).toBe('nhan_rieng_khong_duoc')
    expect(f.notify).toHaveBeenCalledTimes(1)
    expect(f.notify.mock.calls[0][0]).toContain('Lý do: không nhắn riêng được bình luận này.')
    // Hội thoại chờ người: lần chạy sau không báo lại.
    const g = fakes([decision])
    expect(await runBot(payload, id, g.deps)).toBe('paused')
    expect(g.notify).not.toHaveBeenCalled()
  })

  it('nhắn riêng lỗi thì giữ tin lỗi, chuyển bố và báo rõ là tin nhắn riêng', async () => {
    const privText = 'Cấu hình 15 triệu gồm ...'
    for (const [kind, status] of [
      ['temporary', 503],
      ['other', 403],
    ] as const) {
      const root = customerComment()
      const id = await ingest(root)
      const f = fakes([{ kind: 'private_reply', publicText: 'Dạ shop đã nhắn riêng anh/chị ạ', privateText: privText }])
      f.privateReply.mockRejectedValueOnce(new SocialApiError(kind, status, null, `Zernio private: HTTP ${status}`))
      expect(await runBot(payload, id, f.deps)).toBe('handed_off')
      expect(f.replyToComment).toHaveBeenCalledTimes(1)
      const c = await conv(id)
      expect(c.status).toBe('waiting')
      expect(c.handoffReason).toBe(kind)
      expect(c.privateReplySent).toBeFalsy()
      expect(f.notify).toHaveBeenCalledTimes(1)
      expect(f.notify.mock.calls[0][0]).toContain('Hộp thư (Bình luận): Khách Thử cần người trả lời. Lý do: nhắn riêng cho khách bị lỗi.')
      // Câu công khai đã tới khách. Tin nhắn riêng giữ lại với lỗi để bố thấy.
      const bots = await bySender(id, 'bot')
      expect(bots.map((b) => [b.text, b.error])).toEqual([
        ['Dạ shop đã nhắn riêng anh/chị ạ', null],
        [disclosure(brand) + '\n' + privText, `Zernio private: HTTP ${status}`],
      ])
      expect(bots[1].externalId).toBeFalsy()
      // Hội thoại chờ người: lần chạy sau không gửi gì, không báo lại.
      const g = fakes()
      expect(await runBot(payload, id, g.deps)).toBe('paused')
      expect(g.replyToComment).not.toHaveBeenCalled()
      expect(g.privateReply).not.toHaveBeenCalled()
      expect(g.notify).not.toHaveBeenCalled()
    }
  })

  it('bình luận đã được nhắn riêng ở chỗ khác thì ghi dấu cho bình luận đó, không báo bố', async () => {
    const root = customerComment()
    const id = await ingest(root)
    const f = fakes([{ kind: 'private_reply', publicText: 'Dạ shop inbox ạ', privateText: 'Chào anh/chị' }])
    f.privateReply.mockRejectedValueOnce(new SocialApiError('private_reply_used', 400, null, 'Zernio private: HTTP 400'))
    expect(await runBot(payload, id, f.deps)).toBe('replied')
    expect(f.notify).not.toHaveBeenCalled()
    const c = await conv(id)
    expect(c.privateReplySent).toBe(true)
    expect(c.status).toBe('bot')
    // Câu công khai đã tới khách; tin nhắn riêng giữ lại với dấu "đã nhắn riêng ở nơi khác" (chưa tới khách).
    const bots = await bySender(id, 'bot')
    expect(bots.map((b) => [b.text, b.isPrivate, b.error])).toEqual([
      ['Dạ shop inbox ạ', false, null],
      [disclosure(brand) + '\n' + 'Chào anh/chị', true, PRIVATE_USED_ELSEWHERE],
    ])
    expect(await privateReplyUsed(payload, id, root.commentId)).toBe(true)
    // Hộp thư: nút "Nhắn riêng" tắt cho bình luận này, tin hiện là không gửi.
    const t = (await loadThread(payload, id, NOW, false))!
    expect(t.reply).toMatchObject({ publicComment: true, privateComment: false })
    expect(t.messages.find((m) => m.isPrivate)).toMatchObject({ usedElsewhere: true, sending: false })
    // Tin khách đã có câu trả lời công khai: lần chạy sau không gửi gì.
    const g = fakes()
    expect(await runBot(payload, id, g.deps)).toBe('nothing_new')
  })

  it('không nhắn riêng bình luận quá 7 ngày: không đăng câu công khai, chuyển người', async () => {
    const root = customerComment({ at: later(-8 * DAY) })
    const id = await ingest(root)
    const f = fakes([{ kind: 'private_reply', publicText: 'Dạ shop inbox ạ', privateText: 'Chào anh/chị' }])
    expect(await runBot(payload, id, f.deps)).toBe('handed_off')
    expect(f.replyToComment).not.toHaveBeenCalled()
    expect(f.privateReply).not.toHaveBeenCalled()
    const c = await conv(id)
    expect(c.status).toBe('waiting')
    expect(c.handoffReason).toBe('nhan_rieng_khong_duoc')
    expect(c.privateReplySent).toBeFalsy()
    expect(f.notify).toHaveBeenCalledTimes(1)
    expect(await bySender(id, 'bot')).toHaveLength(0)

    // Bot chỉ trả lời công khai (không hứa nhắn riêng) thì bình luận cũ vẫn được trả lời.
    const old = customerComment({ at: later(-8 * DAY) })
    const id2 = await ingest(old)
    const g = fakes()
    expect(await runBot(payload, id2, g.deps)).toBe('replied')
    expect(g.replyToComment).toHaveBeenCalledTimes(1)
  })

  it('khiếu nại thì không trả lời công khai', async () => {
    const root = customerComment({ text: 'Shop bán hàng lỗi mà không đổi' })
    const id = await ingest(root)
    const f = fakes([{ kind: 'handoff', reason: 'khách khiếu nại' }])
    expect(await runBot(payload, id, f.deps)).toBe('handed_off')
    expect(f.replyToComment).not.toHaveBeenCalled()
    expect(f.privateReply).not.toHaveBeenCalled()
    expect(f.sendMessage).not.toHaveBeenCalled()
    const c = await conv(id)
    expect(c.status).toBe('waiting')
    expect(c.handoffReason).toBe('khách khiếu nại')
    expect(c.botLockUntil).toBeFalsy()
    expect(f.notify).toHaveBeenCalledTimes(1)
    expect(f.notify.mock.calls[0][0]).toBe(
      `Hộp thư (Bình luận): Khách Thử cần người trả lời. Lý do: khách khiếu nại. Tin: "Shop bán hàng lỗi mà không đổi". Mở: ${(await loadShopInfo(payload)).siteUrl}/admin/hop-thu?id=${id}`,
    )
    expect(await bySender(id, 'bot')).toHaveLength(0)
  })

  it('skip thì đóng hội thoại', async () => {
    const root = customerComment({ text: 'Nguyễn Văn A' })
    const id = await ingest(root)
    const f = fakes([{ kind: 'skip' }])
    expect(await runBot(payload, id, f.deps)).toBe('skipped')
    expect(f.reply).toHaveBeenCalledTimes(1)
    expect(f.replyToComment).not.toHaveBeenCalled()
    expect(f.notify).not.toHaveBeenCalled()
    expect((await conv(id)).status).toBe('done')

    // Bình luận không có chữ (chỉ ảnh hay sticker): bỏ qua mà không gọi bot.
    const empty = customerComment({ text: '' })
    const id2 = await ingest(empty)
    const g = fakes()
    expect(await runBot(payload, id2, g.deps)).toBe('skipped')
    expect(g.reply).not.toHaveBeenCalled()
    expect(g.replyToComment).not.toHaveBeenCalled()
    expect((await conv(id2)).status).toBe('done')
    expect(await bySender(id2, 'bot')).toHaveLength(0)
  })
})
