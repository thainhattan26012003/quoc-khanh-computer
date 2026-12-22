import type Anthropic from '@anthropic-ai/sdk'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { botModel, requestExtras, webBotModel } from '@/lib/inbox/bot/client'
import { generateReply, type CreateMessage, type ReplyDeps } from '@/lib/inbox/bot/reply'
import type { ShopInfo } from '@/lib/inbox/bot/shop'
import { toolsFor } from '@/lib/inbox/bot/tools'

const shop: ShopInfo = { brandName: 'Quốc Khánh', address: 'A', hotline: '0900', openingHours: '8-20', siteUrl: 'https://x.vn', zaloGreeting: '' }

type Block = Record<string, unknown>
const msg = (stop_reason: string, content: Block[]) => ({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason, content }) as unknown as Anthropic.Beta.BetaMessage
const text = (t: string) => ({ type: 'text', text: t })
const tool = (name: string, input: Record<string, unknown>, id = 'tu_1') => ({ type: 'tool_use', id, name, input })

function setup(replies: Anthropic.Beta.BetaMessage[], over: Partial<ReplyDeps> = {}) {
  let i = 0
  const createMessage = vi.fn(async () => replies[Math.min(i++, replies.length - 1)]) as unknown as ReturnType<typeof vi.fn> & CreateMessage
  const searchProducts = vi.fn(async () => [])
  const deps: ReplyDeps = { createMessage, searchProducts, model: 'claude-opus-5-5', ...over }
  return { createMessage, searchProducts, deps }
}
const input = (over = {}) => ({ channel: 'messenger' as const, turns: [{ role: 'customer' as const, text: 'chào' }], shop, ...over })

describe('generateReply', () => {
  it('trả lời thẳng khi model kết thúc lượt', async () => {
    const { createMessage, deps } = setup([msg('end_turn', [text('Dạ **có** ạ')])])
    expect(await generateReply(input(), deps)).toEqual({ kind: 'reply', text: 'Dạ có ạ' })
    expect(createMessage).toHaveBeenCalledTimes(1)
    const p = createMessage.mock.calls[0][0] as unknown as Record<string, unknown>
    expect(p.max_tokens).toBe(4000)
    expect(p.output_config).toEqual({ effort: 'low' })
    expect(p).not.toHaveProperty('thinking')
    expect(p.fallbacks).toBe('default')
  })

  it('chạy công cụ tra sản phẩm rồi trả lời', async () => {
    const { createMessage, searchProducts, deps } = setup([
      msg('tool_use', [tool('search_products', { query: 'ram 8gb' }, 'tu_9')]),
      msg('end_turn', [text('Dạ còn ạ')]),
    ])
    const r = await generateReply(input(), deps)
    expect(r).toEqual({ kind: 'reply', text: 'Dạ còn ạ' })
    expect(searchProducts).toHaveBeenCalledWith('ram 8gb')
    const second = createMessage.mock.calls[1][0] as unknown as { messages: { role: string; content: unknown }[] }
    const last = second.messages[second.messages.length - 1]
    expect(last.role).toBe('user')
    const results = last.content as { type: string; tool_use_id: string }[]
    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({ type: 'tool_result', tool_use_id: 'tu_9' })
  })

  it('hand_off kết thúc ngay', async () => {
    const { createMessage, deps } = setup([msg('tool_use', [tool('hand_off', { reason: 'bảo hành' })])])
    expect(await generateReply(input(), deps)).toEqual({ kind: 'handoff', reason: 'bảo hành' })
    expect(createMessage).toHaveBeenCalledTimes(1)
  })

  it('private_reply và skip trả quyết định ở kênh bình luận', async () => {
    const a = setup([msg('tool_use', [tool('private_reply', { public_text: 'Dạ em nhắn riêng', private_text: 'Chào anh' })])])
    expect(await generateReply(input({ channel: 'comment' }), a.deps)).toEqual({ kind: 'private_reply', publicText: 'Dạ em nhắn riêng', privateText: 'Chào anh' })
    const b = setup([msg('tool_use', [tool('skip', {})])])
    expect(await generateReply(input({ channel: 'comment' }), b.deps)).toEqual({ kind: 'skip' })
  })

  it('private_reply và skip chỉ có ở kênh bình luận', () => {
    const names = (c: 'messenger' | 'comment' | 'web') => toolsFor(c).map((t) => t.name)
    expect(names('messenger')).not.toContain('private_reply')
    expect(names('messenger')).not.toContain('skip')
    expect(names('comment')).toEqual(expect.arrayContaining(['private_reply', 'skip', 'search_products', 'shop_info', 'hand_off']))
    for (const t of toolsFor('comment')) {
      expect(t.strict).toBe(true)
      expect((t.input_schema as { additionalProperties?: boolean }).additionalProperties).toBe(false)
    }
  })

  it('hết giờ thì chuyển người', async () => {
    const times = [0, 0, 15_000]
    const { createMessage, deps } = setup([msg('tool_use', [tool('shop_info', {})])], { nowMs: () => times.shift() ?? 15_000 })
    expect(await generateReply(input(), deps)).toEqual({ kind: 'handoff', reason: 'het_gio' })
    expect(createMessage).toHaveBeenCalledTimes(1)
  })

  it('refusal thì chuyển người', async () => {
    const { deps } = setup([msg('refusal', [])])
    expect(await generateReply(input(), deps)).toEqual({ kind: 'handoff', reason: 'tu_choi' })
  })

  it('max_tokens và loại khác', async () => {
    expect(await generateReply(input(), setup([msg('max_tokens', [text('x')])]).deps)).toEqual({ kind: 'handoff', reason: 'qua_dai' })
    expect(await generateReply(input(), setup([msg('pause_turn', [])]).deps)).toEqual({ kind: 'handoff', reason: 'khac' })
  })

  it('end_turn rỗng thì chuyển người, dài thì cắt 1000 ký tự', async () => {
    expect(await generateReply(input(), setup([msg('end_turn', [text('  *  ')])]).deps)).toEqual({ kind: 'handoff', reason: 'khong_co_cau_tra_loi' })
    const r = await generateReply(input(), setup([msg('end_turn', [text('a'.repeat(1500))])]).deps)
    expect(r.kind === 'reply' && r.text.length).toBe(1000)
  })

  it('quá 4 lần gọi thì chuyển người', async () => {
    const { createMessage, deps } = setup([msg('tool_use', [tool('search_products', { query: 'ram' })])])
    expect(await generateReply(input(), deps)).toEqual({ kind: 'handoff', reason: 'qua_nhieu_buoc' })
    expect(createMessage).toHaveBeenCalledTimes(4)
  })

  it('bỏ lượt cửa hàng ở đầu và chỉ giữ 20 lượt cuối', async () => {
    const a = setup([msg('end_turn', [text('ok')])])
    await generateReply(input({ turns: [{ role: 'shop', text: 'Chào' }, { role: 'customer', text: 'hi' }] }), a.deps)
    const first = a.createMessage.mock.calls[0][0] as unknown as { messages: { role: string }[] }
    expect(first.messages[0].role).toBe('user')
    expect(first.messages).toHaveLength(1)

    const turns = Array.from({ length: 30 }, (_, i) => ({ role: (i % 2 ? 'shop' : 'customer') as 'shop' | 'customer', text: `t${i}` }))
    const b = setup([msg('end_turn', [text('ok')])])
    await generateReply(input({ turns }), b.deps)
    const m = (b.createMessage.mock.calls[0][0] as unknown as { messages: { role: string }[] }).messages
    expect(m.length).toBeLessThanOrEqual(20)
    expect(m[0].role).toBe('user')
  })

  it('đưa nội dung bài viết vào lời nhắc kênh bình luận', async () => {
    const a = setup([msg('end_turn', [text('ok')])])
    await generateReply(input({ channel: 'comment', post: { content: 'Bài về chuột Logitech' } }), a.deps)
    const p = a.createMessage.mock.calls[0][0] as unknown as { system: string }
    expect(p.system).toContain('Bài về chuột Logitech')
  })
})

describe('generateReply (sửa vòng 1)', () => {
  it('bỏ lượt rỗng ở giữa lịch sử', async () => {
    const a = setup([msg('end_turn', [text('ok')])])
    await generateReply(input({ turns: [{ role: 'customer', text: 'a' }, { role: 'customer', text: '  ' }, { role: 'shop', text: '' }, { role: 'customer', text: 'b' }] }), a.deps)
    const m = (a.createMessage.mock.calls[0][0] as unknown as { messages: { content: string }[] }).messages
    expect(m.map((x) => x.content)).toEqual(['a', 'b'])
  })

  it('tìm không thấy thì trả searchUrl đã encode', async () => {
    const a = setup([msg('tool_use', [tool('search_products', { query: 'chuột không dây' }, 'tu_s')]), msg('end_turn', [text('ok')])])
    await generateReply(input(), a.deps)
    const m = (a.createMessage.mock.calls[1][0] as unknown as { messages: { content: unknown }[] }).messages
    const r = (m[m.length - 1].content as { content: string }[])[0]
    expect(JSON.parse(r.content)).toEqual({ found: 0, searchUrl: 'https://x.vn/tim-kiem?q=chu%E1%BB%99t%20kh%C3%B4ng%20d%C3%A2y' })
  })
})

describe('requestExtras', () => {
  it('claude-opus-5-5 có fallbacks, model khác thì rỗng', () => {
    expect(requestExtras('claude-opus-5-5')).toEqual({ betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
    expect(requestExtras('claude-sonnet-5-5')).toHaveProperty('fallbacks', 'default')
    expect(requestExtras('claude-haiku-5-5')).toEqual({})
  })
})

describe('model theo kênh', () => {
  afterEach(() => {
    delete process.env.BOT_MODEL
    delete process.env.BOT_MODEL_WEB
  })
  it('BOT_MODEL_WEB chỉ đổi model của chat web, trống thì như BOT_MODEL', () => {
    delete process.env.BOT_MODEL
    delete process.env.BOT_MODEL_WEB
    expect(webBotModel()).toBe('claude-opus-5-5')
    process.env.BOT_MODEL = 'claude-sonnet-5-5'
    expect(webBotModel()).toBe('claude-sonnet-5-5')
    process.env.BOT_MODEL_WEB = 'claude-haiku-5-5'
    expect(webBotModel()).toBe('claude-haiku-5-5')
    expect(botModel()).toBe('claude-sonnet-5-5')
  })
})

describe('buildSystemPrompt theo kênh', () => {
  const WEB_LINES = [
    'Đây là khung chat trên web của cửa hàng. Khách muốn mua hay đặt hàng thì không gọi hand_off: hướng dẫn thêm vào giỏ và đặt hàng trên web, hoặc nhắn Zalo cửa hàng.',
    'Không hỏi số điện thoại hay địa chỉ của khách.',
  ]
  it('dòng riêng của web chỉ có ở kênh web', async () => {
    const { buildSystemPrompt } = await import('@/lib/inbox/bot/prompt')
    for (const l of WEB_LINES) expect(buildSystemPrompt('web', shop)).toContain(l)
    for (const ch of ['messenger', 'comment'] as const) for (const l of WEB_LINES) expect(buildSystemPrompt(ch, shop)).not.toContain(l)
  })
  it('trên web, khách muốn mua không phải lý do chuyển người; Messenger và bình luận thì vẫn là', async () => {
    const { buildSystemPrompt } = await import('@/lib/inbox/bot/prompt')
    expect(buildSystemPrompt('web', shop)).not.toContain('muốn đặt mua')
    for (const ch of ['messenger', 'comment'] as const) expect(buildSystemPrompt(ch, shop)).toContain('muốn đặt mua hay muốn gặp người')
  })
})
