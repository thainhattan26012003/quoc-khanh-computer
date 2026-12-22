import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import type { BotDecision } from '@/lib/inbox/bot/reply'
import { runBot, type RunDeps } from '@/lib/inbox/bot/run'
import { loadShopInfo } from '@/lib/inbox/bot/shop'
import { disclosure, HANDOFF_TEXT } from '@/lib/inbox/copy'
import { ingestEvent } from '@/lib/inbox/ingest'
import { parseZernioEvent, SocialApiError, type InboxEvent, type SocialApi } from '@/lib/inbox/social'
import { addMessage, findOrCreateConversation, isUnanswered, recentMessages } from '@/lib/inbox/store'
import config from '@/payload.config'

// 10 giờ sáng giờ Việt Nam.
const NOW = new Date('2026-12-22T03:00:00.000Z')
const later = (ms: number) => new Date(NOW.getTime() + ms)

let payload: Payload
let brand: string
let savedBotEnabled: boolean | null | undefined

const uid = () => crypto.randomUUID()
const fx = (n: string) => JSON.parse(readFileSync(resolve(__dirname, '../fixtures/zernio', n), 'utf8'))

type MessageIn = Extract<InboxEvent, { type: 'message_in' }>
const incoming = (o: Partial<MessageIn> = {}): MessageIn => ({
  type: 'message_in',
  eventId: uid(),
  accountId: 'acc',
  conversationExternalId: uid(),
  customerId: uid(),
  customerName: 'Khách Chạy Bot',
  messageExternalId: uid(),
  text: 'Còn RAM DDR4 8GB không shop?',
  hasAttachment: false,
  at: later(-60_000),
  ...o,
})

async function ingest(ev: InboxEvent): Promise<number> {
  const r = await ingestEvent(payload, ev, NOW)
  if ('skipped' in r) throw new Error(`ingest bỏ qua: ${r.skipped}`)
  return r.conversationId
}

/** Một hội thoại Messenger mới, mỗi chữ là một tin khách, cách nhau một giây, tin cuối một giây trước `NOW`. */
async function newConversation(texts: (string | null)[] = ['Còn RAM DDR4 8GB không shop?']) {
  const externalId = uid()
  let id = 0
  for (const [i, text] of texts.entries()) {
    id = await ingest(incoming({ conversationExternalId: externalId, text, at: later(-(texts.length - i) * 1000) }))
  }
  return { id, externalId }
}

function fakes(o: { now?: Date } = {}) {
  const sendMessage = vi.fn<SocialApi['sendMessage']>(async () => ({ messageExternalId: `fake_${uid()}` }))
  const replyToComment = vi.fn<SocialApi['replyToComment']>(async () => ({ commentId: `fake_${uid()}` }))
  const privateReply = vi.fn<SocialApi['privateReply']>(async () => ({ messageExternalId: `fake_${uid()}` }))
  const reply = vi.fn<RunDeps['reply']>(async (): Promise<BotDecision> => ({ kind: 'reply', text: 'Còn hàng ạ' }))
  const notify = vi.fn<RunDeps['notify']>(async () => ({ ok: true }))
  const deps: RunDeps = { social: { sendMessage, replyToComment, privateReply }, reply, notify, now: () => o.now ?? NOW }
  return { deps, sendMessage, replyToComment, privateReply, reply, notify }
}

const conv = (id: number) => payload.findByID({ collection: 'conversations', id, overrideAccess: true, depth: 0 })
const msgs = async (id: number) =>
  (
    await payload.find({
      collection: 'inbox-messages',
      overrideAccess: true,
      where: { conversation: { equals: id } },
      sort: ['sentAt', 'id'],
      limit: 100,
      depth: 0,
    })
  ).docs
const botMsgs = async (id: number) => (await msgs(id)).filter((m) => m.sender === 'bot')
const setBotEnabled = (v: boolean | null | undefined) =>
  payload.updateGlobal({ slug: 'site-settings', data: { botEnabled: v }, overrideAccess: true })

describe('chạy bot cho một hội thoại', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    savedBotEnabled = (await payload.findGlobal({ slug: 'site-settings', overrideAccess: true, depth: 0 })).botEnabled
    await setBotEnabled(true)
    brand = (await loadShopInfo(payload)).brandName
  })

  afterAll(async () => {
    await setBotEnabled(savedBotEnabled)
  })

  it('runBot trả lời và giới thiệu ở tin đầu', async () => {
    const { id, externalId } = await newConversation()
    const f = fakes()
    expect(await runBot(payload, id, f.deps)).toBe('replied')
    expect(f.sendMessage).toHaveBeenCalledTimes(1)
    const sent = f.sendMessage.mock.calls[0][0]
    expect(sent.text).toBe(disclosure(brand) + '\n' + 'Còn hàng ạ')
    const customer = (await msgs(id)).find((m) => m.sender === 'customer')!
    const hash = createHash('sha256').update(sent.text).digest('hex').slice(0, 12)
    expect(sent.idempotencyKey).toMatch(new RegExp(`^bot:${customer.id}:[0-9a-f]{12}$`))
    expect(sent.idempotencyKey).toBe(`bot:${customer.id}:${hash}`)
    expect(sent.conversationExternalId).toBe(externalId)
    expect(sent.humanAgent).toBeFalsy()
    const returned = await f.sendMessage.mock.results[0].value
    const bots = await botMsgs(id)
    expect(bots).toHaveLength(1)
    expect(bots[0].externalId).toBe(returned.messageExternalId)
    expect(bots[0].text).toBe(sent.text)
    const input = f.reply.mock.calls[0][0]
    expect(input.channel).toBe('messenger')
    expect(input.shop.brandName).toBe(brand)
    expect(input.turns).toEqual([{ role: 'customer', text: 'Còn RAM DDR4 8GB không shop?' }])
    expect((await conv(id)).botLockUntil).toBeFalsy()
  })

  it('không giới thiệu lại trong 24 giờ', async () => {
    const { id, externalId } = await newConversation()
    expect(await runBot(payload, id, fakes().deps)).toBe('replied')
    await ingest(incoming({ conversationExternalId: externalId, text: 'Giá bao nhiêu shop?', at: later(120_000) }))
    const f = fakes({ now: later(300_000) })
    expect(await runBot(payload, id, f.deps)).toBe('replied')
    expect(f.sendMessage.mock.calls[0][0].text).toBe('Còn hàng ạ')
    const turns = f.reply.mock.calls[0][0].turns
    expect(turns.map((t) => t.role)).toEqual(['customer', 'shop', 'customer'])
  })

  it('bot nhận lại từ người thì giới thiệu lại, dù đã có tin bot trong 24 giờ', async () => {
    const H = 3600_000
    for (const human of ['staff_app', 'staff_inbox'] as const) {
      const { id, externalId } = await newConversation()
      expect(await runBot(payload, id, fakes().deps)).toBe('replied')
      // Bố trả lời (app Meta: tin vọng message.sent; Hộp thư: tin staff_inbox), bot tạm dừng 12 giờ.
      if (human === 'staff_app') {
        const out: InboxEvent = {
          type: 'message_out', eventId: uid(), accountId: 'acc', conversationExternalId: externalId, customerId: null,
          messageExternalId: uid(), text: 'Dạ anh qua cửa hàng xem nhé', sentVia: null, at: later(60_000),
        }
        expect(await ingestEvent(payload, out, later(60_000))).toMatchObject({ runBot: false })
      } else {
        await addMessage(payload, { conversation: id, sender: 'staff_inbox', text: 'Dạ anh qua cửa hàng xem nhé', sentAt: later(60_000), externalId: uid() })
        await payload.update({ collection: 'conversations', id, overrideAccess: true, data: { botPausedUntil: later(60_000 + 12 * H).toISOString() } })
      }
      // Hết tạm dừng, khách nhắn tiếp (tin bot đầu mới 13 giờ trước): câu bot lại có câu giới thiệu.
      await ingest(incoming({ conversationExternalId: externalId, text: 'Shop còn mở cửa không?', at: later(13 * H) }))
      const f = fakes({ now: later(13 * H + 60_000) })
      expect(await runBot(payload, id, f.deps)).toBe('replied')
      expect(f.sendMessage.mock.calls[0][0].text, human).toBe(disclosure(brand) + '\n' + 'Còn hàng ạ')
      expect(f.reply.mock.calls[0][0].turns.map((t) => t.role)).toEqual(['customer', 'shop', 'shop', 'customer'])

      // Câu sau đó (tin cuối phía cửa hàng là của bot) thì không giới thiệu nữa.
      await ingest(incoming({ conversationExternalId: externalId, text: 'Mấy giờ đóng cửa?', at: later(13 * H + 120_000) }))
      const g = fakes({ now: later(13 * H + 180_000) })
      expect(await runBot(payload, id, g.deps)).toBe('replied')
      expect(g.sendMessage.mock.calls[0][0].text).toBe('Còn hàng ạ')
    }
  })

  it('runBot trả lời một lần cho tin dồn dập', async () => {
    const texts = ['Shop ơi', 'Còn RAM DDR4 không', 'Loại 16GB ấy']
    const { id } = await newConversation(texts)
    const f = fakes()
    const outcomes = await Promise.all([runBot(payload, id, f.deps), runBot(payload, id, f.deps), runBot(payload, id, f.deps)])
    expect(outcomes.sort()).toEqual(['busy', 'busy', 'replied'])
    expect(f.sendMessage).toHaveBeenCalledTimes(1)
    expect(f.reply).toHaveBeenCalledTimes(1)
    const turns = f.reply.mock.calls[0][0].turns
    expect(turns.filter((t) => t.role === 'customer').map((t) => t.text)).toEqual(texts)
    expect(await botMsgs(id)).toHaveLength(1)
  })

  it('runBot chuyển người khi tin không có chữ', async () => {
    const parsed = parseZernioEvent(fx('message-received-image.json'))
    if (parsed?.type !== 'message_in') throw new Error('fixture không phải tin đến')
    expect(parsed.text).toBeNull()
    const id = await ingest({ ...parsed, eventId: uid(), conversationExternalId: uid(), customerId: uid(), messageExternalId: uid(), at: later(-1000) })
    const f = fakes()
    expect(await runBot(payload, id, f.deps)).toBe('handed_off')
    expect(f.reply).not.toHaveBeenCalled()
    expect(f.sendMessage).toHaveBeenCalledTimes(1)
    expect(f.sendMessage.mock.calls[0][0].text).toBe(disclosure(brand) + '\n' + HANDOFF_TEXT)
    const c = await conv(id)
    expect(c.status).toBe('waiting')
    expect(c.handoffReason).toBe('khong_co_chu')
    expect(c.botLockUntil).toBeFalsy()
    expect(f.notify).toHaveBeenCalledTimes(1)
    expect(f.notify.mock.calls[0][0]).toContain(`/admin/hop-thu?id=${id}`)
    expect(f.notify.mock.calls[0][0]).toContain('Lý do: khách gửi ảnh hoặc sticker.')
    expect(await botMsgs(id)).toHaveLength(1)
  })

  it('runBot không gửi khi bố vừa trả lời', async () => {
    const { id } = await newConversation()
    const f = fakes()
    f.reply.mockImplementation(async () => {
      await payload.update({ collection: 'conversations', id, overrideAccess: true, data: { botPausedUntil: later(3600_000).toISOString() } })
      return { kind: 'reply', text: 'Còn hàng ạ' }
    })
    expect(await runBot(payload, id, f.deps)).toBe('paused')
    expect(f.reply).toHaveBeenCalledTimes(1)
    expect(f.sendMessage).not.toHaveBeenCalled()
    expect(await botMsgs(id)).toHaveLength(0)
    expect((await conv(id)).botLockUntil).toBeFalsy()
  })

  it('runBot nghỉ ban đêm', async () => {
    const { id } = await newConversation()
    const f = fakes({ now: new Date('2026-12-22T18:00:00.000Z') })
    expect(await runBot(payload, id, f.deps)).toBe('quiet')
    expect(f.reply).not.toHaveBeenCalled()
    expect(f.sendMessage).not.toHaveBeenCalled()
    expect(f.notify).not.toHaveBeenCalled()
    expect((await conv(id)).botLockUntil).toBeFalsy()
  })

  it('runBot tắt khi botEnabled false', async () => {
    const { id } = await newConversation()
    const f = fakes()
    await setBotEnabled(false)
    try {
      expect(await runBot(payload, id, f.deps)).toBe('disabled')
    } finally {
      await setBotEnabled(true)
    }
    expect(f.reply).not.toHaveBeenCalled()
    expect(f.sendMessage).not.toHaveBeenCalled()
  })

  it('lỗi ngoài cửa sổ thì chuyển người', async () => {
    const { id } = await newConversation()
    const f = fakes()
    f.sendMessage.mockRejectedValue(new SocialApiError('outside_window', 400, '10', 'Ngoài cửa sổ 24 giờ'))
    expect(await runBot(payload, id, f.deps)).toBe('failed')
    const c = await conv(id)
    expect(c.status).toBe('waiting')
    expect(c.handoffReason).toBe('outside_window')
    expect(c.botLockUntil).toBeFalsy()
    expect(f.notify).toHaveBeenCalledTimes(1)
    expect(f.notify.mock.calls[0][0]).toContain(`/admin/hop-thu?id=${id}`)
    expect(f.notify.mock.calls[0][0]).toContain('Lý do: quá thời gian Meta cho phép trả lời.')
  })

  it('lỗi tạm thời thì lưu tin lỗi, giữ bot, báo bố, lần chạy sau trả lời lại đúng tin khách', async () => {
    const { id } = await newConversation()
    const f = fakes()
    f.sendMessage.mockRejectedValue(new SocialApiError('temporary', 503, null, 'Zernio bận'))
    expect(await runBot(payload, id, f.deps)).toBe('failed')
    const c = await conv(id)
    expect(c.status).toBe('bot')
    expect(c.handoffReason).toBeFalsy()
    expect(c.botLockUntil).toBeFalsy()
    expect(f.notify).toHaveBeenCalledTimes(1)
    expect(f.notify.mock.calls[0][0]).toContain('Lý do: Zernio lỗi tạm thời.')
    expect(f.notify.mock.calls[0][0]).toContain(`/admin/hop-thu?id=${id}`)
    const failed = await botMsgs(id)
    expect(failed).toHaveLength(1)
    expect(failed[0].error).toBeTruthy()
    expect(failed[0].externalId).toBeFalsy()

    // Không có tin khách mới: lần chạy sau vẫn trả lời tin khách cũ, vẫn giới thiệu (tin lỗi chưa tới khách) và không đưa tin lỗi vào lịch sử.
    const g = fakes({ now: later(60_000) })
    expect(await runBot(payload, id, g.deps)).toBe('replied')
    expect(g.sendMessage).toHaveBeenCalledTimes(1)
    expect(g.sendMessage.mock.calls[0][0].idempotencyKey).toBe(f.sendMessage.mock.calls[0][0].idempotencyKey)
    expect(g.sendMessage.mock.calls[0][0].text).toBe(disclosure(brand) + '\n' + 'Còn hàng ạ')
    expect(g.reply.mock.calls[0][0].turns).toEqual([{ role: 'customer', text: 'Còn RAM DDR4 8GB không shop?' }])
    expect(g.notify).not.toHaveBeenCalled()
    expect(await botMsgs(id)).toHaveLength(2)
  })

  it('gửi câu chuyển người lỗi tạm thời thì vẫn giữ bot và báo bố', async () => {
    const id = await ingest(incoming({ text: null, hasAttachment: true, at: later(-1000) }))
    const f = fakes()
    f.sendMessage.mockRejectedValue(new SocialApiError('temporary', null, null, 'Zernio: lỗi mạng hoặc hết giờ'))
    expect(await runBot(payload, id, f.deps)).toBe('failed')
    const c = await conv(id)
    expect(c.status).toBe('bot')
    expect(c.handoffReason).toBeFalsy()
    expect(f.notify).toHaveBeenCalledTimes(1)
    expect(f.notify.mock.calls[0][0]).toContain('Lý do: Zernio lỗi tạm thời.')
    const failed = await botMsgs(id)
    expect(failed).toHaveLength(1)
    expect(failed[0].text).toBe(disclosure(brand) + '\n' + HANDOFF_TEXT)
    expect(failed[0].error).toBeTruthy()

    const g = fakes({ now: later(60_000) })
    expect(await runBot(payload, id, g.deps)).toBe('handed_off')
    expect(g.sendMessage.mock.calls[0][0].text).toBe(disclosure(brand) + '\n' + HANDOFF_TEXT)
    const after = await conv(id)
    expect(after.status).toBe('waiting')
    expect(after.handoffReason).toBe('khong_co_chu')
  })

  it('bot lỗi thì chuyển người với lý do loi_bot', async () => {
    const { id } = await newConversation()
    const f = fakes()
    f.reply.mockRejectedValue(new Error('Claude hỏng'))
    expect(await runBot(payload, id, f.deps)).toBe('failed')
    const c = await conv(id)
    expect(c.status).toBe('waiting')
    expect(c.handoffReason).toBe('loi_bot')
    expect(c.botLockUntil).toBeFalsy()
    expect(f.sendMessage).not.toHaveBeenCalled()
    expect(f.notify).toHaveBeenCalledTimes(1)
    expect(f.notify.mock.calls[0][0]).toContain('Lý do: bot gặp lỗi.')
  })

  it('tin khách tới lúc bot đang soạn thì bỏ câu cũ, trả lời một lần cho cả hai', async () => {
    const { id, externalId } = await newConversation(['Shop ơi'])
    const f = fakes()
    f.reply
      .mockImplementationOnce(async () => {
        await ingest(incoming({ conversationExternalId: externalId, text: 'Còn SSD 512GB không?', at: later(-500) }))
        return { kind: 'reply', text: 'Dạ shop nghe ạ' }
      })
      .mockImplementationOnce(async () => ({ kind: 'reply', text: 'Dạ còn SSD ạ' }))
    expect(await runBot(payload, id, f.deps)).toBe('replied')
    expect(f.reply).toHaveBeenCalledTimes(2)
    expect(f.reply.mock.calls[1][0].turns.map((t) => t.text)).toEqual(['Shop ơi', 'Còn SSD 512GB không?'])
    expect(f.sendMessage).toHaveBeenCalledTimes(1)
    expect(f.sendMessage.mock.calls[0][0].text).toBe(disclosure(brand) + '\n' + 'Dạ còn SSD ạ')
    expect(await botMsgs(id)).toHaveLength(1)
  })

  it('tin khách tới sau khi bot gửi thì chạy lại, chỉ một lần, còn tin thì báo bố', async () => {
    const { id, externalId } = await newConversation()
    const f = fakes()
    let n = 0
    f.sendMessage.mockImplementation(async () => {
      n++
      await ingest(incoming({ conversationExternalId: externalId, text: `Hỏi thêm ${n}`, at: later(n * 1000) }))
      return { messageExternalId: `fake_${uid()}` }
    })
    expect(await runBot(payload, id, f.deps)).toBe('replied')
    expect(f.sendMessage).toHaveBeenCalledTimes(2)
    expect(f.reply).toHaveBeenCalledTimes(2)
    expect(f.reply.mock.calls[1][0].turns.at(-1)).toEqual({ role: 'customer', text: 'Hỏi thêm 1' })
    expect(f.sendMessage.mock.calls[1][0].text).toBe('Còn hàng ạ')
    expect(f.sendMessage.mock.calls[1][0].idempotencyKey).not.toBe(f.sendMessage.mock.calls[0][0].idempotencyKey)
    // Tin tới trong lần gửi cuối: không còn lượt chạy lại, webhook của tin đó đã nhận 'busy', nên báo bố.
    expect(f.notify).toHaveBeenCalledTimes(1)
    expect(f.notify.mock.calls[0][0]).toContain('Lý do: khách nhắn thêm khi bot đang trả lời.')
    expect(f.notify.mock.calls[0][0]).toContain('Tin: "Hỏi thêm 2"')
    expect(f.notify.mock.calls[0][0]).toContain(`/admin/hop-thu?id=${id}`)
    expect((await conv(id)).status).toBe('bot')
  })

  it('tin khách tới lúc bot đang gửi, giờ gửi sớm hơn câu bot, vẫn được trả lời ở lượt chạy lại', async () => {
    const { id, externalId } = await newConversation()
    const f = fakes()
    // Giờ Meta của tin khách (ev.at) sớm hơn giờ bot gửi, nhưng tin được lưu sau khi bot đã soạn xong.
    f.sendMessage.mockImplementationOnce(async () => {
      await ingest(incoming({ conversationExternalId: externalId, text: 'Có giao hàng không?', at: later(-500) }))
      return { messageExternalId: `fake_${uid()}` }
    })
    expect(await runBot(payload, id, f.deps)).toBe('replied')
    expect(f.reply).toHaveBeenCalledTimes(2)
    expect(f.reply.mock.calls[1][0].turns.at(-1)).toEqual({ role: 'customer', text: 'Có giao hàng không?' })
    expect(f.sendMessage).toHaveBeenCalledTimes(2)
    expect(await botMsgs(id)).toHaveLength(2)
    expect(isUnanswered(await recentMessages(payload, id, 30, 'arrival'))).toBe(false)
    expect(f.notify).not.toHaveBeenCalled()
  })

  it('không có tin khách mới hoặc quá 24 giờ thì không làm gì', async () => {
    const old = await newConversation()
    const f = fakes({ now: later(25 * 3600_000) })
    expect(await runBot(payload, old.id, f.deps)).toBe('nothing_new')

    const answered = await newConversation()
    expect(await runBot(payload, answered.id, fakes().deps)).toBe('replied')
    const g = fakes({ now: later(60_000) })
    expect(await runBot(payload, answered.id, g.deps)).toBe('nothing_new')

    for (const x of [f, g]) {
      expect(x.reply).not.toHaveBeenCalled()
      expect(x.sendMessage).not.toHaveBeenCalled()
    }
    expect((await conv(old.id)).botLockUntil).toBeFalsy()
  })

  it('kênh khác messenger thì bỏ qua', async () => {
    const c = await findOrCreateConversation(payload, { channel: 'web', externalId: uid() })
    await addMessage(payload, { conversation: c.id, sender: 'customer', text: 'Chào shop', sentAt: later(-1000) })
    const f = fakes()
    expect(await runBot(payload, c.id, f.deps)).toBe('skipped')
    expect(f.reply).not.toHaveBeenCalled()
    expect(f.sendMessage).not.toHaveBeenCalled()
    expect((await conv(c.id)).botLockUntil).toBeFalsy()
  })
})
