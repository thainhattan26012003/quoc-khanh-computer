import { getPayload, type Payload, type PayloadRequest } from 'payload'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { createZernioWebhookEndpoint } from '@/endpoints/webhooks/zernio'
import { convKey } from '@/lib/inbox/types'
import config from '@/payload.config'
import { zernioSign } from '../helpers/zernioSign'

let payload: Payload
const SECRET = `whsec_${Buffer.from('khoa-thu-nghiem').toString('base64')}`
const uid = () => crypto.randomUUID()
const NOW = new Date('2026-12-22T03:00:05.000Z')

const body = (o: { conv?: string; msg?: string; account?: string; test?: boolean } = {}) =>
  JSON.stringify({
    id: uid(),
    type: 'message.received',
    apiVersion: 2,
    createdAt: '2026-12-22T03:00:00.000Z',
    ...(o.test ? { test: true } : {}),
    data: {
      conversation: { id: o.conv ?? uid(), participantId: uid() },
      object: {
        id: o.msg ?? uid(), accountId: o.account ?? 'acc_fb_01', platform: 'facebook',
        message: 'Còn RAM DDR4 8GB không shop?', senderName: 'Khách Thử', attachments: [], sentVia: null,
        createdAt: '2026-12-22T03:00:00.000Z',
      },
    },
  })

const makeReq = (raw: string, o: { secret?: string; id?: string; ts?: number } = {}) => {
  const id = o.id ?? uid()
  const ts = o.ts ?? Math.floor(NOW.getTime() / 1000)
  const headers = {
    'webhook-id': id,
    'webhook-timestamp': String(ts),
    'webhook-signature': zernioSign({ id, timestamp: ts, rawBody: raw, secret: o.secret ?? SECRET }),
  }
  return Object.assign(new Request('http://localhost/api/webhooks/zernio', { method: 'POST', headers, body: raw }), {
    payload, context: {}, routeParams: {},
  }) as unknown as PayloadRequest
}

const setup = (o: { secret?: string | undefined; accountId?: string | undefined } = {}) => {
  const runBot = vi.fn(async () => 'replied')
  const ep = createZernioWebhookEndpoint({
    runBot,
    secret: () => ('secret' in o ? o.secret : SECRET),
    accountId: () => ('accountId' in o ? o.accountId : 'acc_fb_01'),
    now: () => NOW,
  })
  return { ep, runBot }
}
const tick = () => new Promise((r) => setTimeout(r, 20))
const find = async (conv: string) =>
  (await payload.find({ collection: 'conversations', overrideAccess: true, where: { key: { equals: convKey('messenger', conv) } } })).docs

describe('webhook Zernio', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
  })

  it('thiếu khóa thì 503', async () => {
    const { ep, runBot } = setup({ secret: undefined })
    const res = await ep.handler(makeReq(body()))
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: 'not_configured' })
    expect(runBot).not.toHaveBeenCalled()
  })

  it('thiếu ZERNIO_ACCOUNT_ID thì 503, không lưu gì', async () => {
    for (const accountId of [undefined, '']) {
      const { ep, runBot } = setup({ accountId })
      const conv = uid()
      const res = await ep.handler(makeReq(body({ conv })))
      expect(res.status).toBe(503)
      expect(await res.json()).toEqual({ error: 'not_configured' })
      await tick()
      expect(await find(conv)).toHaveLength(0)
      expect(runBot).not.toHaveBeenCalled()
    }
  })

  it('sai chữ ký thì 401 và không lưu gì', async () => {
    const { ep, runBot } = setup()
    const conv = uid()
    const res = await ep.handler(makeReq(body({ conv }), { secret: `whsec_${Buffer.from('khoa-khac').toString('base64')}` }))
    expect(res.status).toBe(401)
    await tick()
    expect(await find(conv)).toHaveLength(0)
    expect(runBot).not.toHaveBeenCalled()
  })

  it('tin đến hợp lệ thì lưu và gọi bot', async () => {
    const { ep, runBot } = setup()
    const conv = uid()
    const res = await ep.handler(makeReq(body({ conv })))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    await tick()
    const docs = await find(conv)
    expect(docs).toHaveLength(1)
    expect(runBot).toHaveBeenCalledTimes(1)
    expect(runBot).toHaveBeenCalledWith(payload, docs[0]!.id)
  })

  it('gửi lại cùng sự kiện thì 200 và không gọi bot lần hai', async () => {
    const { ep, runBot } = setup()
    const raw = body()
    expect((await ep.handler(makeReq(raw))).status).toBe(200)
    await tick()
    expect((await ep.handler(makeReq(raw))).status).toBe(200)
    await tick()
    expect(runBot).toHaveBeenCalledTimes(1)
  })

  it('tài khoản khác thì bỏ qua', async () => {
    const { ep, runBot } = setup({ accountId: 'khac' })
    const conv = uid()
    const res = await ep.handler(makeReq(body({ conv })))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, ignored: true })
    await tick()
    expect(await find(conv)).toHaveLength(0)
    expect(runBot).not.toHaveBeenCalled()
  })

  it('sự kiện test của Zernio thì bỏ qua', async () => {
    const { ep, runBot } = setup()
    const res = await ep.handler(makeReq(body({ test: true })))
    expect(await res.json()).toEqual({ ok: true, ignored: true })
    expect(runBot).not.toHaveBeenCalled()
  })

  it('thân không phải JSON thì 400', async () => {
    const { ep } = setup()
    expect((await ep.handler(makeReq('khong phai json'))).status).toBe(400)
  })
})
