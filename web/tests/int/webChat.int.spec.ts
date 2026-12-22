import { sql } from '@payloadcms/db-postgres/drizzle'
import { getPayload, type Payload, type PayloadRequest } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { createChatEndpoint } from '@/endpoints/chat'
import { WEB_HANDOFF_TEXT, WEB_LIMIT_TEXT, WEB_NIGHT_TEXT, WEB_OFF_TEXT } from '@/lib/inbox/copy'
import { dbOf } from '@/lib/inventory/ledger'
import { addMessage, findConversationByExternalId, recentMessages } from '@/lib/inbox/store'
import { handleWebChat, WEB_DAILY_CAP } from '@/lib/inbox/webChat'
import type { BotDecision } from '@/lib/inbox/bot/reply'
import config from '@/payload.config'

let payload: Payload
const uid = () => crypto.randomUUID()
const randIp = () => `203.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}-${uid()}`
// Một ngày ngẫu nhiên xa trong tương lai (2032–2090): tin của test khác không thể rơi vào ngày này.
const year = 2032 + Math.floor(Math.random() * 58)
const month = Math.floor(Math.random() * 12)
const day = 1 + Math.floor(Math.random() * 27)
// 10 giờ sáng giờ Việt Nam = 03:00 UTC.
const MORNING = new Date(Date.UTC(year, month, day, 3, 0, 0))
// 1 giờ sáng giờ Việt Nam = 18:00 UTC ngày trước.
// Ngày 28 riêng cho test trần 300 tin: các test khác dùng ngày 1–27 nên không bị trần này chặn.
const CAP_DAY = new Date(Date.UTC(year, month, 28, 3, 0, 0))
const NIGHT = new Date(Date.UTC(year, month, day - 1, 18, 0, 0))

const sessions: string[] = []
const extraConvs: number[] = []
const ips: string[] = []
const newSession = () => {
	const s = uid()
	sessions.push(s)
	return s
}
const replyOf = (d: BotDecision) => vi.fn(async (_x: Parameters<typeof handleWebChat>[2]['reply'] extends (a: infer A) => unknown ? A : never) => d)

describe('chat trên web', () => {
	beforeAll(async () => {
		payload = await getPayload({ config })
	})

	afterAll(async () => {
		const db = await dbOf({ payload })
		const ids = [...extraConvs]
		for (const s of sessions) {
			const c = await findConversationByExternalId(payload, 'web', s)
			if (c) ids.push(c.id)
		}
		for (const id of ids) {
			await db.execute(sql`DELETE FROM inbox_messages WHERE conversation_id = ${id}`)
			await db.execute(sql`DELETE FROM conversations WHERE id = ${id}`)
		}
		for (const ip of ips) await db.execute(sql`DELETE FROM request_logs WHERE kind = 'chat' AND key = ${ip}`)
		for (const s of sessions) await db.execute(sql`DELETE FROM request_logs WHERE kind = 'chat' AND key = ${`session:${s}`}`)
	})

	it('trả lời và lưu hai tin', async () => {
		const session = newSession()
		const reply = replyOf({ kind: 'reply', text: 'Dạ còn ạ' })
		const r = await handleWebChat(payload, { session, text: 'RAM 8GB còn không?', ip: randIp() }, { reply, now: MORNING })
		expect(r).toEqual({ kind: 'reply', text: 'Dạ còn ạ' })
		const conv = (await findConversationByExternalId(payload, 'web', session))!
		const msgs = await recentMessages(payload, conv.id, 10, 'arrival')
		expect(msgs.map((m) => [m.sender, m.text])).toEqual([['customer', 'RAM 8GB còn không?'], ['bot', 'Dạ còn ạ']])
		const arg = reply.mock.calls[0][0] as unknown as { channel: string; turns: { role: string; text: string }[] }
		expect(arg.channel).toBe('web')
		expect(arg.turns).toEqual([{ role: 'customer', text: 'RAM 8GB còn không?' }])
	})

	it('chuyển Zalo kèm câu hỏi đã chép', async () => {
		const session = newSession()
		await payload.updateGlobal({ slug: 'site-settings', overrideAccess: true, data: { zaloGreeting: 'Chào shop' } })
		const reply = replyOf({ kind: 'handoff', reason: 'bao_hanh' })
		const r = await handleWebChat(payload, { session, text: 'Bảo hành bao lâu?', ip: randIp() }, { reply, now: MORNING })
		expect(r.kind).toBe('zalo')
		if (r.kind !== 'zalo') return
		expect(r.text).toBe(WEB_HANDOFF_TEXT)
		expect(r.zaloText.startsWith('Chào shop')).toBe(true)
		expect(r.zaloText).toContain('Bảo hành bao lâu?')
		const conv = (await findConversationByExternalId(payload, 'web', session))!
		expect(conv.status).toBe('done')
		expect(conv.handoffReason).toBe('bao_hanh')
		const msgs = await recentMessages(payload, conv.id, 10, 'arrival')
		expect(msgs.at(-1)).toMatchObject({ sender: 'bot', text: WEB_HANDOFF_TEXT })
	})

	it('bot lỗi thì chuyển Zalo như handoff', async () => {
		const session = newSession()
		const reply = vi.fn(async (_x: unknown): Promise<BotDecision> => {
			throw new Error('boom')
		})
		const r = await handleWebChat(payload, { session, text: 'Giá card?', ip: randIp() }, { reply, now: MORNING })
		expect(r.kind).toBe('zalo')
		expect((await findConversationByExternalId(payload, 'web', session))!.status).toBe('done')
	})

	it('ban đêm thì không gọi bot', async () => {
		const session = newSession()
		const reply = replyOf({ kind: 'reply', text: 'x' })
		const r = await handleWebChat(payload, { session, text: 'Xin chào', ip: randIp() }, { reply, now: NIGHT })
		expect(r).toEqual({ kind: 'night', text: WEB_NIGHT_TEXT })
		expect(reply).not.toHaveBeenCalled()
	})

	it('công tắc tắt bot thì không gọi bot', async () => {
		const session = newSession()
		await payload.updateGlobal({ slug: 'site-settings', overrideAccess: true, data: { botEnabled: false } })
		try {
			const reply = replyOf({ kind: 'reply', text: 'x' })
			const r = await handleWebChat(payload, { session, text: 'Xin chào', ip: randIp() }, { reply, now: MORNING })
			expect(r).toEqual({ kind: 'off', text: WEB_OFF_TEXT })
			expect(reply).not.toHaveBeenCalled()
		} finally {
			await payload.updateGlobal({ slug: 'site-settings', overrideAccess: true, data: { botEnabled: true } })
		}
	})

	it('đủ 300 câu trong ngày thì dừng, tin của kênh khác không tính', async () => {
		const web = await payload.create({
			collection: 'conversations',
			overrideAccess: true,
			data: { key: `web:${uid()}`, channel: 'web', externalId: uid(), status: 'bot' },
		})
		const other = await payload.create({
			collection: 'conversations',
			overrideAccess: true,
			data: { key: `messenger:${uid()}`, channel: 'messenger', externalId: uid(), status: 'bot' },
		})
		extraConvs.push(web.id, other.id)
		const db = await dbOf({ payload })
		const at = CAP_DAY.toISOString()
		const seed = (conv: number, n: number) =>
			db.execute(sql`INSERT INTO inbox_messages (conversation_id, sender, text, sent_at, has_attachment, updated_at, created_at)
				SELECT ${conv}, 'bot', 'x', ${at}::timestamptz, false, now(), now() FROM generate_series(1, ${n})`)
		await seed(other.id, 50)
		await seed(web.id, WEB_DAILY_CAP - 1)
		const reply = replyOf({ kind: 'reply', text: 'Dạ' })
		const session = newSession()
		const ok = await handleWebChat(payload, { session, text: 'Còn hàng không?', ip: randIp() }, { reply, now: CAP_DAY })
		expect(ok.kind).toBe('reply') // 299 + tin của messenger chưa đủ 300
		const session2 = newSession()
		const r = await handleWebChat(payload, { session: session2, text: 'Còn hàng không?', ip: randIp() }, { reply, now: CAP_DAY })
		expect(r).toEqual({ kind: 'limit', text: WEB_LIMIT_TEXT })
		expect(reply).toHaveBeenCalledTimes(1)
	})

	it('ip không lưu dạng gốc', async () => {
		const session = newSession()
		const ip = randIp()
		await handleWebChat(payload, { session, text: 'Chào', ip }, { reply: replyOf({ kind: 'reply', text: 'Dạ' }), now: MORNING })
		const conv = (await findConversationByExternalId(payload, 'web', session))!
		expect(conv.ipHash).toHaveLength(16)
		expect(conv.ipHash).toMatch(/^[0-9a-f]{16}$/)
		expect(conv.ipHash).not.toBe(ip)
	})

	it('mã phiên của kênh khác không khớp hội thoại web', async () => {
		const session = newSession()
		const m = await payload.create({
			collection: 'conversations',
			overrideAccess: true,
			data: { key: `messenger:${session}`, channel: 'messenger', externalId: session, status: 'waiting' },
		})
		extraConvs.push(m.id)
		await addMessage(payload, { conversation: m.id, sender: 'customer', text: 'tin messenger', sentAt: MORNING })
		const reply = replyOf({ kind: 'reply', text: 'Dạ' })
		await handleWebChat(payload, { session, text: 'tin web', ip: randIp() }, { reply, now: MORNING })
		const arg = reply.mock.calls[0][0] as unknown as { turns: { text: string }[] }
		expect(arg.turns.map((t) => t.text)).toEqual(['tin web'])
	})

	describe('endpoint', () => {
		const call = (body: unknown, ip: string, reply = replyOf({ kind: 'reply', text: 'Dạ' })) => {
			ips.push(ip)
			const ep = createChatEndpoint({ reply, now: () => MORNING })
			const req = Object.assign(
				new Request('http://localhost/api/chat', {
					method: 'POST',
					headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
					body: JSON.stringify(body),
				}),
				{ payload, context: {}, routeParams: {} },
			) as unknown as PayloadRequest
			return ep.handler(req) as Promise<Response>
		}

		it('trả 200 kèm no-store', async () => {
			const res = await call({ session: newSession(), text: '  Chào  ' }, randIp())
			expect(res.status).toBe(200)
			expect(res.headers.get('cache-control')).toBe('no-store')
			expect(await res.json()).toEqual({ kind: 'reply', text: 'Dạ' })
		})

		it('chặn câu thứ 11 trong 10 phút của cùng phiên', async () => {
			const session = newSession()
			for (let i = 0; i < 10; i++) expect((await call({ session, text: `câu ${i}` }, randIp())).status).toBe(200)
			const res = await call({ session, text: 'câu 11' }, randIp())
			expect(res.status).toBe(429)
			expect(await res.json()).toEqual({ error: 'rate_limited' })
		})

		it('chặn câu thứ 11 trong 10 phút của cùng IP', async () => {
			const ip = randIp()
			for (let i = 0; i < 10; i++) expect((await call({ session: newSession(), text: `câu ${i}` }, ip)).status).toBe(200)
			expect((await call({ session: newSession(), text: 'câu 11' }, ip)).status).toBe(429)
		})

		it('từ chối câu dài 501 ký tự', async () => {
			const res = await call({ session: newSession(), text: 'a'.repeat(501) }, randIp())
			expect(res.status).toBe(400)
			expect((await res.json()).fieldErrors.text).toBeTruthy()
		})

		it('từ chối câu rỗng và phiên không phải UUID', async () => {
			expect((await call({ session: newSession(), text: '   ' }, randIp())).status).toBe(400)
			expect((await call({ session: 'abc', text: 'xin chào' }, randIp())).status).toBe(400)
			expect((await call('rác', randIp())).status).toBe(400)
		})
	})
})
