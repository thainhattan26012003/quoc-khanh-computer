import { getPayload, type Payload, type PayloadRequest } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { staffInboxReplyEndpoint } from '@/endpoints/staff/inboxReply'
import { loadInboxList, loadThread } from '@/lib/inbox/staffRead'
import { setStatus, staffReply } from '@/lib/inbox/staffWrite'
import { SocialApiError, type SocialApi } from '@/lib/inbox/social/types'
import { addMessage, pauseBotUntil, SENDING } from '@/lib/inbox/store'
import { loadTodo } from '@/lib/staff/todo'
import type { Channel, ConvStatus } from '@/lib/inbox/types'
import config from '@/payload.config'

let payload: Payload
let userId: number
const uid = () => crypto.randomUUID()
const NOW = new Date('2026-12-22T10:00:00.000Z')
const ago = (ms: number) => new Date(NOW.getTime() - ms)
const H = 3600_000

const made: number[] = []
// Ngày ngẫu nhiên từ 2031: hàng của test luôn đứng đầu nhóm trạng thái của nó trong CSDL dùng chung.
const FUTURE = new Date(Date.UTC(2031 + Math.floor(Math.random() * 60), Math.floor(Math.random() * 12), 1 + Math.floor(Math.random() * 28), 12))

async function makeConv(o: { post?: { content: string; permalink: string }; future?: boolean; channel?: Channel; status?: ConvStatus; inboundAgo?: number | null; name?: string; lastAgo?: number; handoffReason?: string } = {}) {
  const channel = o.channel ?? 'messenger'
  const at = (ms: number) => new Date((o.future ? FUTURE : NOW).getTime() - ms)
  const ext = uid()
  const c = await payload.create({
    collection: 'conversations',
    overrideAccess: true,
    data: {
      key: `${channel}:${ext}`,
      channel,
      externalId: ext,
      customerName: o.name ?? 'Khách Thử',
      status: o.status ?? 'bot',
      handoffReason: o.handoffReason ?? null,
      ...(o.post ? { post: o.post } : {}),
    },
  })
  made.push(c.id)
  if (o.inboundAgo !== null && o.inboundAgo !== undefined) {
    await addMessage(payload, { conversation: c.id, sender: 'customer', text: 'Còn hàng không?', sentAt: at(o.inboundAgo), externalId: uid() })
  } else if (o.lastAgo !== undefined) {
    await addMessage(payload, { conversation: c.id, sender: 'bot', text: 'Dạ', sentAt: at(o.lastAgo), externalId: uid() })
  }
  return c
}

const fakeSocial = () => {
  const sendMessage = vi.fn(async () => ({ messageExternalId: uid() }))
  const replyToComment = vi.fn(async (_: { commentId: string; text: string; idempotencyKey: string }) => ({ commentId: uid() }))
  const privateReply = vi.fn(async (_: { commentId: string; text: string; idempotencyKey: string }) => ({ messageExternalId: uid() }))
  const social: SocialApi = { sendMessage, replyToComment, privateReply } as unknown as SocialApi
  return { social, sendMessage, replyToComment, privateReply }
}
const deps = (social: SocialApi) => ({ social, now: NOW, humanAgent: false })
const customerCommentId = async (conversation: number) =>
  (await payload.find({ collection: 'inbox-messages', overrideAccess: true, where: { conversation: { equals: conversation }, sender: { equals: 'customer' } }, limit: 1, depth: 0 })).docs[0].externalId!

describe('Hộp thư: API cho nhân viên', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    const u = await payload.create({ collection: 'users', data: { email: `inbox-${uid()}@test.local`, password: 'Passw0rd!x', name: 'Hộp thư' } })
    userId = u.id
  })

  it('danh sách đưa hội thoại chờ lên đầu', async () => {
    const name = `Ds-${uid()}`
    const newer = await makeConv({ future: true, channel: 'comment', name, inboundAgo: 1 * H })
    const waiting = await makeConv({ future: true, channel: 'comment', name, status: 'waiting', inboundAgo: 5 * H })
    const list = await loadInboxList(payload, { channel: 'comment', status: null, page: 1 })
    const ids = list.rows.map((r) => r.id)
    expect(ids).toContain(waiting.id)
    expect(ids).toContain(newer.id)
    expect(ids.indexOf(waiting.id)).toBeLessThan(ids.indexOf(newer.id))
    // Mọi dòng waiting đứng trước mọi dòng không waiting.
    const firstNonWaiting = list.rows.findIndex((r) => r.status !== 'waiting')
    expect(firstNonWaiting).toBeGreaterThan(0)
    expect(list.rows.slice(firstNonWaiting).every((r) => r.status !== 'waiting')).toBe(true)
    expect(list.pageSize).toBe(30)
    const row = list.rows.find((r) => r.id === waiting.id)!
    expect(row).toMatchObject({ channel: 'comment', customerName: name, lastText: 'Còn hàng không?', lastSender: 'customer' })
  })

  it('lọc theo kênh và trạng thái', async () => {
    const web = await makeConv({ future: true, channel: 'web', status: 'done', lastAgo: H })
    const byChannel = await loadInboxList(payload, { channel: 'web', status: null, page: 1 })
    expect(byChannel.rows.every((r) => r.channel === 'web')).toBe(true)
    const byStatus = await loadInboxList(payload, { channel: null, status: 'done', page: 1 })
    expect(byStatus.rows.every((r) => r.status === 'done')).toBe(true)
    expect(byChannel.rows.map((r) => r.id)).toContain(web.id)
    expect(byStatus.rows.map((r) => r.id)).toContain(web.id)
    const both = await loadInboxList(payload, { channel: 'web', status: 'done', page: 1 })
    expect(both.rows.map((r) => r.id)).toContain(web.id)
    const wrong = await loadInboxList(payload, { channel: 'messenger', status: 'done', page: 1 })
    expect(wrong.rows.map((r) => r.id)).not.toContain(web.id)
  })

  it('luồng tin trả cửa sổ 24 giờ', async () => {
    const c = await makeConv({ inboundAgo: 2 * H })
    const t = (await loadThread(payload, c.id, NOW, false))!
    expect(t.reply.message).toEqual({ allowed: true, humanAgent: false, endsAt: new Date(ago(2 * H).getTime() + 24 * H).toISOString() })
    expect(t.messages).toHaveLength(1)
    expect(t.messages[0]).toMatchObject({ sender: 'customer', text: 'Còn hàng không?', sending: false, error: null })
    expect(t.reply.publicComment).toBe(false)
    expect(await loadThread(payload, 999_999_999, NOW, false)).toBeNull()
  })

  it('tin bot đang gửi quá 2 phút thì hiện là gửi lỗi', async () => {
    const c = await makeConv({ inboundAgo: 10 * 60_000 })
    await addMessage(payload, { conversation: c.id, sender: 'bot', text: 'Dạ cũ', sentAt: ago(3 * 60_000), error: SENDING })
    await addMessage(payload, { conversation: c.id, sender: 'bot', text: 'Dạ mới', sentAt: ago(60_000), error: SENDING })
    const t = (await loadThread(payload, c.id, NOW, false))!
    const byText = (x: string) => t.messages.find((m) => m.text === x)!
    expect(byText('Dạ cũ')).toMatchObject({ sending: false, error: SENDING })
    expect(byText('Dạ mới')).toMatchObject({ sending: true })
  })

  it('danh sách không lấy chỗ giữ của bot (chưa có chữ) làm tin cuối', async () => {
    const c = await makeConv({ future: true, channel: 'web', status: 'bot', inboundAgo: 2 * 60_000, name: `Web-${uid()}` })
    await addMessage(payload, { conversation: c.id, sender: 'bot', text: null, sentAt: new Date(FUTURE.getTime() - 60_000), error: SENDING })
    const list = await loadInboxList(payload, { channel: 'web', status: 'bot', page: 1 })
    expect(list.rows.find((r) => r.id === c.id)).toMatchObject({ lastSender: 'customer', lastText: 'Còn hàng không?' })
  })

  it('quá 24 giờ chỉ gửi được khi bật Human Agent', async () => {
    const c = await makeConv({ inboundAgo: 30 * H })
    expect((await loadThread(payload, c.id, NOW, false))!.reply.message.allowed).toBe(false)
    const on = (await loadThread(payload, c.id, NOW, true))!.reply.message
    expect(on).toMatchObject({ allowed: true, humanAgent: true })
    expect(on.endsAt).toBe(new Date(ago(30 * H).getTime() + 7 * 24 * H).toISOString())
  })

  it('trả lời từ Hộp thư lưu tin và tạm dừng bot 12 giờ', async () => {
    const c = await makeConv({ status: 'waiting', inboundAgo: 2 * H })
    const { social, sendMessage } = fakeSocial()
    const key = uid()
    const r = await staffReply(payload, c.id, { kind: 'message', text: 'Dạ còn ạ', clientKey: key }, userId, { social, now: NOW, humanAgent: false })
    expect(r).toEqual({ ok: true })
    expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({ conversationExternalId: c.externalId, text: 'Dạ còn ạ', idempotencyKey: `staff:${c.id}:${key}` }))
    const after = await payload.findByID({ collection: 'conversations', id: c.id, overrideAccess: true })
    expect(after.status).toBe('bot')
    expect(new Date(after.botPausedUntil!).getTime()).toBe(NOW.getTime() + 12 * H)
    const t = (await loadThread(payload, c.id, NOW, false))!
    const mine = t.messages.find((m) => m.sender === 'staff_inbox')!
    expect(mine.text).toBe('Dạ còn ạ')
    const stored = await payload.findByID({ collection: 'inbox-messages', id: mine.id, overrideAccess: true, depth: 0 })
    expect(stored.staffUser).toBe(userId)
  })

  it('quá cửa sổ thì không gửi', async () => {
    const c = await makeConv({ inboundAgo: 8 * 24 * H })
    const { social, sendMessage } = fakeSocial()
    const r = await staffReply(payload, c.id, { kind: 'message', text: 'Dạ', clientKey: uid() }, userId, { social, now: NOW, humanAgent: true })
    expect(r).toEqual({ ok: false, error: 'outside_window' })
    expect(sendMessage).not.toHaveBeenCalled()
  })

  it('kênh web không trả lời được', async () => {
    const c = await makeConv({ channel: 'web', lastAgo: H })
    const { social, sendMessage } = fakeSocial()
    const r = await staffReply(payload, c.id, { kind: 'message', text: 'Dạ', clientKey: uid() }, userId, { social, now: NOW, humanAgent: false })
    expect(r).toEqual({ ok: false, error: 'not_allowed' })
    expect(sendMessage).not.toHaveBeenCalled()
    expect((await loadThread(payload, c.id, NOW, true))!.reply.message.allowed).toBe(false)
  })

  it('trả lời công khai bình luận', async () => {
    const c = await makeConv({ channel: 'comment', status: 'waiting', inboundAgo: 2 * H })
    const { social, replyToComment, privateReply } = fakeSocial()
    const key = uid()
    const r = await staffReply(payload, c.id, { kind: 'public', text: 'Dạ còn ạ', clientKey: key }, userId, deps(social))
    expect(r).toEqual({ ok: true })
    const commentId = await customerCommentId(c.id)
    expect(replyToComment).toHaveBeenCalledWith({ commentId, text: 'Dạ còn ạ', idempotencyKey: `staff:${c.id}:${key}` })
    expect(privateReply).not.toHaveBeenCalled()
    const after = await payload.findByID({ collection: 'conversations', id: c.id, overrideAccess: true })
    expect(after.status).toBe('bot')
    expect(new Date(after.botPausedUntil!).getTime()).toBe(NOW.getTime() + 12 * H)
    expect(after.privateReplySent).toBeFalsy()
    const mine = (await loadThread(payload, c.id, NOW, false))!.messages.find((m) => m.sender === 'staff_inbox')!
    const stored = await payload.findByID({ collection: 'inbox-messages', id: mine.id, overrideAccess: true, depth: 0 })
    expect(stored).toMatchObject({ text: 'Dạ còn ạ', staffUser: userId, replyToExternalId: commentId })
    expect(stored.externalId).toBe((await replyToComment.mock.results[0].value).commentId)
  })

  it('nhắn riêng rồi thì không nhắn được nữa', async () => {
    const c = await makeConv({ channel: 'comment', inboundAgo: 2 * H })
    const { social, privateReply } = fakeSocial()
    const key = uid()
    expect((await loadThread(payload, c.id, NOW, false))!.reply).toMatchObject({ publicComment: true, privateComment: true })
    const first = await staffReply(payload, c.id, { kind: 'private', text: 'Em nhắn riêng ạ', clientKey: key }, userId, deps(social))
    expect(first).toEqual({ ok: true })
    expect(privateReply).toHaveBeenCalledWith({ commentId: await customerCommentId(c.id), text: 'Em nhắn riêng ạ', idempotencyKey: `staffp:${c.id}:${key}` })
    expect((await payload.findByID({ collection: 'conversations', id: c.id, overrideAccess: true })).privateReplySent).toBe(true)
    expect((await loadThread(payload, c.id, NOW, false))!.reply).toMatchObject({ publicComment: true, privateComment: false })
    const second = await staffReply(payload, c.id, { kind: 'private', text: 'Lần hai', clientKey: uid() }, userId, deps(social))
    expect(second).toEqual({ ok: false, error: 'private_reply_used' })
    expect(privateReply).toHaveBeenCalledTimes(1)
  })

  it('Meta báo đã nhắn riêng thì ghi nhận cho bình luận đó và báo lại', async () => {
    const c = await makeConv({ channel: 'comment', inboundAgo: 2 * H })
    const { social, privateReply } = fakeSocial()
    privateReply.mockRejectedValueOnce(new SocialApiError('private_reply_used', 400, 'private_reply_used', 'đã nhắn riêng'))
    const r = await staffReply(payload, c.id, { kind: 'private', text: 'Dạ', clientKey: uid() }, userId, deps(social))
    expect(r).toEqual({ ok: false, error: 'private_reply_used' })
    const after = await payload.findByID({ collection: 'conversations', id: c.id, overrideAccess: true })
    expect(after.privateReplySent).toBe(true)
    // Gửi không được: không tạm dừng bot, không đổi trạng thái.
    expect(after.botPausedUntil ?? null).toBeNull()
    const t = (await loadThread(payload, c.id, NOW, false))!
    expect(t.reply).toMatchObject({ publicComment: true, privateComment: false })
    const mine = t.messages.filter((m) => m.sender === 'staff_inbox')
    expect(mine).toHaveLength(1)
    expect(mine[0]).toMatchObject({ text: 'Dạ', isPrivate: true, usedElsewhere: true, sending: false })
    // Bấm lại: chặn trước khi gọi Zernio.
    expect(await staffReply(payload, c.id, { kind: 'private', text: 'Dạ', clientKey: uid() }, userId, deps(social))).toEqual({ ok: false, error: 'private_reply_used' })
    expect(privateReply).toHaveBeenCalledTimes(1)
  })

  it('nhắn riêng tính theo từng bình luận: bình luận mới của người khác vẫn nhắn riêng được', async () => {
    const c = await makeConv({ channel: 'comment', inboundAgo: 2 * H })
    const { social, privateReply } = fakeSocial()
    expect(await staffReply(payload, c.id, { kind: 'private', text: 'Em nhắn riêng ạ', clientKey: uid() }, userId, deps(social))).toEqual({ ok: true })
    const first = await customerCommentId(c.id)
    expect((await loadThread(payload, c.id, NOW, false))!.reply.privateComment).toBe(false)
    const second = uid()
    await addMessage(payload, { conversation: c.id, sender: 'customer', text: 'Mình cũng cần tư vấn', sentAt: ago(H), externalId: second, authorId: uid() })
    expect((await loadThread(payload, c.id, NOW, false))!.reply.privateComment).toBe(true)
    expect(await staffReply(payload, c.id, { kind: 'private', text: 'Dạ em nhắn riêng ạ', clientKey: uid() }, userId, deps(social))).toEqual({ ok: true })
    expect(privateReply.mock.calls.map((call) => call[0].commentId)).toEqual([first, second])
    expect((await loadThread(payload, c.id, NOW, false))!.reply.privateComment).toBe(false)
  })

  it('bình luận quá 7 ngày thì chỉ trả lời công khai', async () => {
    const c = await makeConv({ channel: 'comment', inboundAgo: 8 * 24 * H })
    const { social, privateReply } = fakeSocial()
    expect((await loadThread(payload, c.id, NOW, false))!.reply).toMatchObject({ publicComment: true, privateComment: false })
    const r = await staffReply(payload, c.id, { kind: 'private', text: 'Dạ', clientKey: uid() }, userId, deps(social))
    expect(r).toEqual({ ok: false, error: 'outside_window' })
    expect(privateReply).not.toHaveBeenCalled()
  })

  it('kênh bình luận không nhận kind message, Messenger không nhận public', async () => {
    const comment = await makeConv({ channel: 'comment', inboundAgo: H })
    const messenger = await makeConv({ inboundAgo: H })
    const { social, sendMessage, replyToComment } = fakeSocial()
    expect(await staffReply(payload, comment.id, { kind: 'message', text: 'Dạ', clientKey: uid() }, userId, deps(social))).toEqual({ ok: false, error: 'not_allowed' })
    expect(await staffReply(payload, messenger.id, { kind: 'public', text: 'Dạ', clientKey: uid() }, userId, deps(social))).toEqual({ ok: false, error: 'not_allowed' })
    expect(sendMessage).not.toHaveBeenCalled()
    expect(replyToComment).not.toHaveBeenCalled()
  })

  it('luồng tin bình luận có bài đăng', async () => {
    const post = { content: 'Bán card RTX 4060 mới 100%', permalink: 'https://www.facebook.com/page/posts/1' }
    const c = await makeConv({ channel: 'comment', inboundAgo: H, post })
    const t = (await loadThread(payload, c.id, NOW, false))!
    expect(t.post).toEqual(post)
    expect(t.reply.message.allowed).toBe(false)
    expect(t.reply).toMatchObject({ publicComment: true, privateComment: true })
    const messenger = (await loadThread(payload, (await makeConv({ inboundAgo: H })).id, NOW, false))!
    expect(messenger.reply).toMatchObject({ publicComment: false, privateComment: false })
  })

  it('đổi trạng thái', async () => {
    const c = await makeConv({ status: 'bot', inboundAgo: H, handoffReason: 'no_answer' })
    await pauseBotUntil(payload, c.id, new Date(NOW.getTime() + 12 * H))
    await setStatus(payload, c.id, 'take_over', NOW)
    expect((await payload.findByID({ collection: 'conversations', id: c.id, overrideAccess: true })).status).toBe('waiting')
    await setStatus(payload, c.id, 'to_bot', NOW)
    const back = await payload.findByID({ collection: 'conversations', id: c.id, overrideAccess: true })
    expect(back.status).toBe('bot')
    expect(back.handoffReason ?? null).toBeNull()
    expect(back.botPausedUntil ?? null).toBeNull()
    await setStatus(payload, c.id, 'done', NOW)
    expect((await payload.findByID({ collection: 'conversations', id: c.id, overrideAccess: true })).status).toBe('done')
  })

  it('todo đếm hội thoại chờ', async () => {
    const before = await loadTodo(payload, new Date())
    await makeConv({ status: 'waiting', inboundAgo: H })
    const after = await loadTodo(payload, new Date())
    expect(after.inboxWaiting - before.inboxWaiting).toBe(1)
  })

  it('endpoint trả lời từ chối thân sai', async () => {
    const c = await makeConv({ inboundAgo: H })
    const req = (body: unknown) =>
      ({ payload, context: {}, user: { id: userId, collection: 'users' }, routeParams: { id: String(c.id) }, json: async () => body }) as unknown as PayloadRequest
    const res = await staffInboxReplyEndpoint.handler(req({ kind: 'message', text: 'Dạ' }))
    expect(res.status).toBe(400)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    const blank = await staffInboxReplyEndpoint.handler(req({ kind: 'message', text: '   ', clientKey: uid() }))
    expect(blank.status).toBe(400)
  })

  afterAll(async () => {
    // Xóa đúng những gì file này tạo (tin trước, hội thoại sau): hàng ngày 2031 không được ở lại làm đầy trang 1.
    for (const id of made) {
      try {
        await payload.delete({ collection: 'inbox-messages', overrideAccess: true, where: { conversation: { equals: id } } })
      } catch {}
      try {
        await payload.delete({ collection: 'conversations', id, overrideAccess: true })
      } catch {}
    }
  })
})
