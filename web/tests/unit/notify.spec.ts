import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { notifyNewOrder } from '@/lib/notify/notifyNewOrder'
import { sendZaloBot } from '@/lib/notify/zaloBot'

const order = {
  id: 7,
  code: 'QK261213-ABCD',
  total: 250000,
  payment: 'cod' as const,
  customerName: 'Nguyễn A',
  phone: '0912345678',
  lines: [{ nameSnapshot: 'Chuột G304', qty: 2, unitPrice: 125000 }],
}
const settings = { zaloGreeting: 'Chào cửa hàng', notifyEmail: 'shop@example.com' }

function fakePayload(emailOk = true) {
  return {
    sendEmail: emailOk ? vi.fn().mockResolvedValue({}) : vi.fn().mockRejectedValue(new Error('smtp down')),
    db: { drizzle: { execute: vi.fn().mockResolvedValue({ rows: [] }) } },
  }
}
const jsonRes = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

describe('notifications', () => {
  beforeEach(() => {
    process.env.ZALO_BOT_TOKEN = 'secret-token-xyz'
    process.env.ZALO_BOT_CHAT_ID = '555'
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    delete process.env.ZALO_BOT_TOKEN
    delete process.env.ZALO_BOT_CHAT_ID
  })

  it('zalo failure falls back to email and records status', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonRes({ ok: false, error_code: 429 }, 429)))
    const payload = fakePayload(true)
    const r = await notifyNewOrder(order, settings, payload as never)
    expect(r).toBe('email_only')
    expect(payload.sendEmail).toHaveBeenCalledTimes(1)
    expect(payload.sendEmail.mock.calls[0][0].subject).toBe('Đơn mới #QK261213-ABCD – 250.000₫')
    expect(payload.db.drizzle.execute).toHaveBeenCalledTimes(1) // the stored value is checked in tests/int/hardening
  })

  it('zalo ok', async () => {
    const f = vi.fn().mockResolvedValue(jsonRes({ ok: true }))
    vi.stubGlobal('fetch', f)
    const payload = fakePayload(false) // email failing must not matter
    expect(await notifyNewOrder(order, settings, payload as never)).toBe('zalo_ok')
    expect(f.mock.calls[0][0]).toBe('https://bot-api.zaloplatforms.com/botsecret-token-xyz/sendMessage')
    expect(JSON.parse(f.mock.calls[0][1].body)).toMatchObject({ chat_id: '555' })
    expect(payload.sendEmail).toHaveBeenCalledTimes(1) // always tries both
  })

  it('both failing returns failed and never throws', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network https://bot-api/botsecret-token-xyz')))
    const payload = fakePayload(false)
    payload.db.drizzle.execute.mockRejectedValue(new Error('db down'))
    await expect(notifyNewOrder(order, settings, payload as never)).resolves.toBe('failed')
  })

  it('sendZaloBot reports not_configured and never leaks the token', async () => {
    delete process.env.ZALO_BOT_TOKEN
    expect(await sendZaloBot('hi')).toEqual({ ok: false, error: 'not_configured' })
    process.env.ZALO_BOT_TOKEN = 'secret-token-xyz'
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('boom secret-token-xyz')))
    const r = await sendZaloBot('hi')
    expect(r.ok).toBe(false)
    expect(JSON.stringify(r)).not.toContain('secret-token-xyz')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonRes({ ok: false, error_code: 401 }, 200)))
    expect(await sendZaloBot('hi')).toEqual({ ok: false, error: '401' })
  })
})
