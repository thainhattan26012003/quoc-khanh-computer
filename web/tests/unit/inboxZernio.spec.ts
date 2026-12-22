import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { classifyError, createZernioApi, parseZernioEvent, verifyZernioSignature } from '@/lib/inbox/social/zernio'
import { SocialApiError } from '@/lib/inbox/social/types'
import { getSocialApi, humanAgentEnabled } from '@/lib/inbox/social'
import { zernioSign } from '../helpers/zernioSign'

const fx = (n: string) => JSON.parse(readFileSync(resolve(__dirname, '../fixtures/zernio', n), 'utf8'))
const secret = 'whsec_' + Buffer.from('test-secret-key-bytes').toString('base64')
const now = new Date('2026-12-22T03:00:00Z')
const ts = String(Math.floor(now.getTime() / 1000))
const raw = '{"hello":"world"}'
const sig = zernioSign({ id: 'evt_1', timestamp: ts, rawBody: raw, secret })
const base = { id: 'evt_1', timestamp: ts, signature: sig, rawBody: raw, secret, now }

describe('verifyZernioSignature', () => {
  it('nhận chữ ký đúng', () => {
    expect(verifyZernioSignature(base)).toBe(true)
  })
  it('từ chối thân bị sửa, sai khóa, lệch 301 giây, thiếu header', () => {
    expect(verifyZernioSignature({ ...base, rawBody: raw + ' ' })).toBe(false)
    expect(verifyZernioSignature({ ...base, secret: 'whsec_' + Buffer.from('other').toString('base64') })).toBe(false)
    const old = String(Number(ts) - 301)
    expect(
      verifyZernioSignature({ ...base, timestamp: old, signature: zernioSign({ id: 'evt_1', timestamp: old, rawBody: raw, secret }) }),
    ).toBe(false)
    expect(verifyZernioSignature({ ...base, id: null })).toBe(false)
    expect(verifyZernioSignature({ ...base, timestamp: null })).toBe(false)
    expect(verifyZernioSignature({ ...base, signature: null })).toBe(false)
  })
  it('nhận khi một trong hai chữ ký đúng', () => {
    expect(verifyZernioSignature({ ...base, signature: `v1,sai ${sig}` })).toBe(true)
    expect(verifyZernioSignature({ ...base, signature: `v1,sai v1,saiNua` })).toBe(false)
  })
})

describe('parseZernioEvent', () => {
  it('đọc tin đến', () => {
    expect(parseZernioEvent(fx('message-received.json'))).toMatchObject({
      type: 'message_in',
      eventId: 'evt_m1',
      accountId: 'acc_fb_01',
      conversationExternalId: 'conv_fb_001',
      customerId: 'psid_1001',
      customerName: 'Khách Thử',
      messageExternalId: 'm_abc123',
      text: 'Còn RAM DDR4 8GB không shop?',
      hasAttachment: false,
    })
  })
  it('đọc tin chỉ có ảnh và tin bị cắt', () => {
    expect(parseZernioEvent(fx('message-received-image.json'))).toMatchObject({ text: null, hasAttachment: true })
    const trunc = (type: string) => ({
      id: 'evt_t', type, apiVersion: 2, createdAt: '2026-12-22T03:00:00.000Z', dataTruncated: true,
      data: { conversation: { id: 'conv_t', participantId: 'psid_t' }, object: { id: 'm_t', type: 'message', conversationId: 'conv_t', accountId: 'acc_t' } },
    })
    expect(parseZernioEvent(trunc('message.received'))).toMatchObject({
      type: 'message_in', accountId: 'acc_t', conversationExternalId: 'conv_t', customerId: 'psid_t',
      messageExternalId: 'm_t', text: null, hasAttachment: false, customerName: null,
    })
    expect(parseZernioEvent(trunc('message.sent'))).toMatchObject({ type: 'message_out', messageExternalId: 'm_t', text: null, sentVia: null })
    const noConv = trunc('message.received')
    delete (noConv.data as Record<string, unknown>).conversation
    expect(parseZernioEvent(noConv)).toMatchObject({ conversationExternalId: 'conv_t', customerId: null })
  })
  it('đọc tin đi và sentVia', () => {
    expect(parseZernioEvent(fx('message-sent-api.json'))).toMatchObject({ type: 'message_out', sentVia: 'api', messageExternalId: 'm_out789' })
    expect(parseZernioEvent(fx('message-sent-app.json'))).toMatchObject({ type: 'message_out', sentVia: null })
  })
  it('đọc bình luận', () => {
    expect(parseZernioEvent(fx('comment-received.json'))).toMatchObject({
      type: 'comment',
      accountId: 'acc_fb_01',
      commentId: 'acc_fb_01:post_77:cmt_1',
      rootCommentId: 'acc_fb_01:post_77:cmt_1',
      post: { platformPostId: 'post_77', content: 'Khuyến mãi RAM tháng 12' },
      authorId: 'psid_1001',
      authorName: 'Khách Thử',
      isOwner: false,
    })
    expect(parseZernioEvent(fx('comment-owner.json'))).toMatchObject({
      rootCommentId: 'acc_fb_01:post_77:cmt_1',
      commentId: 'acc_fb_01:post_77:cmt_2',
      isOwner: true,
    })
  })
  it('bỏ qua instagram, loại khác và test', () => {
    const m = fx('message-received.json')
    expect(parseZernioEvent({ ...m, data: { ...m.data, object: { ...m.data.object, platform: 'instagram' } } })).toBeNull()
    expect(parseZernioEvent({ ...m, type: 'post.external.created' })).toBeNull()
    expect(parseZernioEvent({ ...m, test: true })).toBeNull()
    expect(parseZernioEvent(null)).toBeNull()
    expect(parseZernioEvent('x')).toBeNull()
  })
})

describe('classifyError', () => {
  it.each([
    [null, '', 'send', 'temporary'],
    [408, '', 'send', 'temporary'],
    [429, '', 'send', 'temporary'],
    [503, '', 'reply', 'temporary'],
    [403, '{"error":{"code":"message_allowance_exceeded"}}', 'send', 'quota'],
    [403, '{"error":{"code":"forbidden","message":"message_allowance_exceeded soon"}}', 'send', 'other'],
    [400, '{"error":"x"}', 'private', 'private_reply_used'],
    [400, '{"error":{"code":2018278}}', 'send', 'outside_window'],
    [400, '{"error":"Message sent outside of allowed window"}', 'send', 'outside_window'],
    [400, '{"error":"bad"}', 'send', 'other'],
    [404, '', 'reply', 'other'],
  ] as const)('%s %s %s → %s', (status, body, op, kind) => {
    expect(classifyError(status, body, op)).toBe(kind)
  })
})

describe('createZernioApi', () => {
  const jsonRes = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

  it('gửi đúng request', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(jsonRes({ messageId: 'm_1' }))
      .mockResolvedValueOnce(jsonRes({ messageId: 'm_2' }))
      .mockResolvedValueOnce(jsonRes({ id: 'c_9' }, 201))
      .mockResolvedValueOnce(jsonRes({ messageId: 'm_3' }, 201))
    const api = createZernioApi({ apiKey: 'sk_test', baseUrl: 'https://zernio.test/v2', fetchFn: fetchFn as never })

    expect(await api.sendMessage({ conversationExternalId: 'conv_1', text: 'Chào', idempotencyKey: 'k1' })).toEqual({ messageExternalId: 'm_1' })
    const [url, init] = fetchFn.mock.calls[0]
    expect(url).toBe('https://zernio.test/v2/messages')
    expect(init.method).toBe('POST')
    expect(init.headers.Authorization).toBe('Bearer sk_test')
    expect(init.headers['Idempotency-Key']).toBe('k1')
    expect(JSON.parse(init.body)).toEqual({ conversationId: 'conv_1', message: 'Chào' })

    await api.sendMessage({ conversationExternalId: 'conv_1', text: 'Chào', idempotencyKey: 'k2', humanAgent: true })
    expect(JSON.parse(fetchFn.mock.calls[1][1].body)).toEqual({
      conversationId: 'conv_1', message: 'Chào', messagingType: 'MESSAGE_TAG', messageTag: 'HUMAN_AGENT',
    })

    expect(await api.replyToComment({ commentId: 'acc:post:cmt', text: 'Dạ', idempotencyKey: 'k3' })).toEqual({ commentId: 'c_9' })
    expect(fetchFn.mock.calls[2][0]).toBe('https://zernio.test/v2/comments/acc%3Apost%3Acmt/replies')
    expect(JSON.parse(fetchFn.mock.calls[2][1].body)).toEqual({ text: 'Dạ' })

    expect(await api.privateReply({ commentId: 'acc:post:cmt', text: 'Dạ', idempotencyKey: 'k4' })).toEqual({ messageExternalId: 'm_3' })
    expect(fetchFn.mock.calls[3][0]).toBe('https://zernio.test/v2/comments/acc%3Apost%3Acmt/private-replies')
  })

  it('ném SocialApiError đúng loại', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonRes({ error: { code: 'message_allowance_exceeded' } }, 403))
    const api = createZernioApi({ apiKey: 'k', fetchFn: fetchFn as never })
    const err = await api.sendMessage({ conversationExternalId: 'c', text: 't', idempotencyKey: 'i' }).catch((e) => e)
    expect(err).toBeInstanceOf(SocialApiError)
    expect(err).toMatchObject({ kind: 'quota', status: 403, code: 'message_allowance_exceeded' })
  })

  it('đọc thân phản hồi lỗi (kết nối đứt giữa chừng) là temporary', async () => {
    for (const status of [200, 503]) {
      const broken = { ok: status < 400, status, text: () => Promise.reject(new Error('socket hang up')) } as unknown as Response
      const api = createZernioApi({ apiKey: 'k', fetchFn: vi.fn().mockResolvedValue(broken) as never })
      const err = await api.sendMessage({ conversationExternalId: 'c', text: 't', idempotencyKey: 'i' }).catch((e) => e)
      expect(err).toBeInstanceOf(SocialApiError)
      expect(err).toMatchObject({ kind: 'temporary', status: null })
    }
  })

  it('lỗi mạng là temporary', async () => {
    const fetchFn = vi.fn().mockRejectedValue(new Error('boom'))
    const api = createZernioApi({ apiKey: 'k', fetchFn: fetchFn as never })
    await expect(api.replyToComment({ commentId: 'a:b:c', text: 't', idempotencyKey: 'i' })).rejects.toMatchObject({ kind: 'temporary', status: null })
  })
})

describe('getSocialApi / humanAgentEnabled', () => {
  afterEach(() => {
    delete process.env.ZERNIO_API_KEY
    delete process.env.ZERNIO_HUMAN_AGENT
  })
  it('thiếu khóa thì ném not_configured', async () => {
    delete process.env.ZERNIO_API_KEY
    await expect(getSocialApi().sendMessage({ conversationExternalId: 'c', text: 't', idempotencyKey: 'i' })).rejects.toMatchObject({ kind: 'not_configured' })
  })
  it('humanAgentEnabled chỉ khi bằng 1', () => {
    expect(humanAgentEnabled()).toBe(false)
    process.env.ZERNIO_HUMAN_AGENT = '1'
    expect(humanAgentEnabled()).toBe(true)
  })
})
