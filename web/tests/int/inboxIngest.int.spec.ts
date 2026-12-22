import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import { AWAY_MESSAGE } from '@/lib/inbox/copy'
import { ingestEvent } from '@/lib/inbox/ingest'
import { claimBotLock, releaseBotLock } from '@/lib/inbox/store'
import { convKey } from '@/lib/inbox/types'
import type { InboxEvent } from '@/lib/inbox/social/types'
import config from '@/payload.config'

let payload: Payload
const uid = () => crypto.randomUUID()

const incoming = (o: Partial<Extract<InboxEvent, { type: 'message_in' }>> = {}): Extract<InboxEvent, { type: 'message_in' }> => ({
  type: 'message_in',
  eventId: uid(),
  accountId: 'acc',
  conversationExternalId: uid(),
  customerId: uid(),
  customerName: 'Khách Thử',
  messageExternalId: uid(),
  text: 'Còn card màn hình không shop?',
  hasAttachment: false,
  at: new Date('2026-12-22T03:00:00.000Z'),
  ...o,
})

const outgoing = (conversationExternalId: string, sentVia: string | null): Extract<InboxEvent, { type: 'message_out' }> => ({
  type: 'message_out',
  eventId: uid(),
  accountId: 'acc',
  conversationExternalId,
  customerId: null,
  messageExternalId: uid(),
  text: 'Dạ còn ạ',
  sentVia,
  at: new Date('2026-12-22T03:05:00.000Z'),
})

const conv = async (externalId: string) =>
  (await payload.find({ collection: 'conversations', overrideAccess: true, where: { key: { equals: convKey('messenger', externalId) } } })).docs[0]

const msgs = async (conversation: number) =>
  (await payload.find({ collection: 'inbox-messages', overrideAccess: true, where: { conversation: { equals: conversation } }, limit: 100 })).docs

describe('ghi tin vào hộp thư', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
  })

  it('ingest tin đến tạo hội thoại và tin khách', async () => {
    const ev = incoming()
    const r = await ingestEvent(payload, ev, new Date())
    expect(r).toMatchObject({ runBot: true })
    const c = await conv(ev.conversationExternalId)
    expect(c.channel).toBe('messenger')
    expect(c.status).toBe('bot')
    expect(c.customerName).toBe('Khách Thử')
    expect(new Date(c.lastInboundAt!).getTime()).toBe(ev.at.getTime())
    const m = await msgs(c.id)
    expect(m).toHaveLength(1)
    expect(m[0].sender).toBe('customer')
  })

  it('ingest bỏ qua sự kiện trùng', async () => {
    const ev = incoming()
    await ingestEvent(payload, ev, new Date())
    expect(await ingestEvent(payload, ev, new Date())).toEqual({ skipped: 'duplicate' })
    expect(await msgs((await conv(ev.conversationExternalId)).id)).toHaveLength(1)
  })

  it('ingest bỏ qua tin vọng của bot', async () => {
    const ev = incoming()
    await ingestEvent(payload, ev, new Date())
    const r = await ingestEvent(payload, outgoing(ev.conversationExternalId, 'api'), new Date())
    expect(r).toEqual({ skipped: 'own_echo' })
    const c = await conv(ev.conversationExternalId)
    expect(await msgs(c.id)).toHaveLength(1)
    expect(c.botPausedUntil).toBeFalsy()
  })

  it('ingest tin bố gửi từ app tạm dừng bot 12 giờ', async () => {
    const ev = incoming()
    await ingestEvent(payload, ev, new Date())
    const now = new Date('2026-12-22T10:00:00.000Z')
    const r = await ingestEvent(payload, outgoing(ev.conversationExternalId, null), now)
    expect(r).toMatchObject({ runBot: false })
    const c = await conv(ev.conversationExternalId)
    expect(new Date(c.botPausedUntil!).getTime()).toBe(now.getTime() + 12 * 3600_000)
    const m = await msgs(c.id)
    expect(m.map((x) => x.sender).sort()).toEqual(['customer', 'staff_app'])
  })

  it('tin vắng mặt của Meta không lưu, không tạm dừng bot', async () => {
    const ev = incoming()
    await ingestEvent(payload, ev, new Date())
    for (const text of [AWAY_MESSAGE, `  ${AWAY_MESSAGE}\n`]) {
      const away = { ...outgoing(ev.conversationExternalId, null), text }
      expect(await ingestEvent(payload, away, new Date('2026-12-22T18:00:00.000Z'))).toEqual({ skipped: 'ignored' })
    }
    const c = await conv(ev.conversationExternalId)
    expect(c.botPausedUntil).toBeFalsy()
    expect((await msgs(c.id)).map((m) => m.sender)).toEqual(['customer'])
    // Chữ khác dù chỉ một chút là bố trả lời: vẫn tạm dừng.
    const other = { ...outgoing(ev.conversationExternalId, null), text: `${AWAY_MESSAGE} Cảm ơn.` }
    expect(await ingestEvent(payload, other, new Date('2026-12-22T18:00:00.000Z'))).toMatchObject({ runBot: false })
  })

  it('tin mới mở lại hội thoại đã xong', async () => {
    const ev = incoming()
    const r = await ingestEvent(payload, ev, new Date())
    if ('skipped' in r) throw new Error('unexpected')
    await payload.update({ collection: 'conversations', id: r.conversationId, overrideAccess: true, data: { status: 'done' } })
    await ingestEvent(payload, incoming({ conversationExternalId: ev.conversationExternalId }), new Date())
    expect((await conv(ev.conversationExternalId)).status).toBe('bot')
  })

  it('claimBotLock chỉ cho một người giữ', async () => {
    const ev = incoming()
    const r = await ingestEvent(payload, ev, new Date())
    if ('skipped' in r) throw new Error('unexpected')
    const now = new Date()
    expect(await claimBotLock(payload, r.conversationId, now, 60)).toBe(true)
    expect(await claimBotLock(payload, r.conversationId, now, 60)).toBe(false)
    await releaseBotLock(payload, r.conversationId)
    expect(await claimBotLock(payload, r.conversationId, now, 60)).toBe(true)
  })

  it('tin đến trễ không kéo lùi mốc tin cuối', async () => {
    const newer = incoming({ at: new Date('2026-12-22T05:00:00.000Z') })
    await ingestEvent(payload, newer, new Date())
    await ingestEvent(payload, incoming({ conversationExternalId: newer.conversationExternalId, at: new Date('2026-12-22T04:00:00.000Z') }), new Date())
    const c = await conv(newer.conversationExternalId)
    expect(new Date(c.lastInboundAt!).getTime()).toBe(newer.at.getTime())
    expect(new Date(c.lastMessageAt!).getTime()).toBe(newer.at.getTime())
  })

  it('tin bố gửi không rút ngắn lần tạm dừng dài hơn', async () => {
    const ev = incoming()
    const r = await ingestEvent(payload, ev, new Date())
    if ('skipped' in r) throw new Error('unexpected')
    const later = new Date('2026-12-30T00:00:00.000Z')
    await payload.update({ collection: 'conversations', id: r.conversationId, overrideAccess: true, data: { botPausedUntil: later.toISOString() } })
    await ingestEvent(payload, outgoing(ev.conversationExternalId, null), new Date('2026-12-22T10:00:00.000Z'))
    expect(new Date((await conv(ev.conversationExternalId)).botPausedUntil!).getTime()).toBe(later.getTime())
  })

  it('claimBotLock giữ lại được khi khóa cũ đã hết hạn', async () => {
    const r = await ingestEvent(payload, incoming(), new Date())
    if ('skipped' in r) throw new Error('unexpected')
    const now = new Date()
    expect(await claimBotLock(payload, r.conversationId, now, 60)).toBe(true)
    expect(await claimBotLock(payload, r.conversationId, new Date(now.getTime() + 61_000), 60)).toBe(true)
  })
})
