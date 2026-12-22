import { getPayload, type Payload, type PayloadRequest } from 'payload'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { createInboxMorningEndpoint } from '@/endpoints/cron/inboxMorning'
import { addMessage } from '@/lib/inbox/store'
import { findUnanswered } from '@/lib/inbox/morning'
import config from '@/payload.config'

let payload: Payload
const uid = () => crypto.randomUUID()
const HOUR = 3600_000
// Một ngày ngẫu nhiên xa trong tương lai (2032–2090), 22:00 UTC = 5:00 giờ Việt Nam: dữ liệu của test khác không thể khớp.
const year = 2032 + Math.floor(Math.random() * 58)
const NOW = new Date(Date.UTC(year, Math.floor(Math.random() * 12), 1 + Math.floor(Math.random() * 28), 22, 0, 0))
const ago = (ms: number) => new Date(NOW.getTime() - ms)

const created: number[] = []

async function conv(o: {
	channel?: 'messenger' | 'comment'
	status?: 'bot' | 'waiting' | 'done'
	pausedUntil?: Date | null
	last: 'customer' | 'bot' | 'none'
	inboundAgo?: number
	botFailed?: boolean
}): Promise<number> {
	const externalId = uid()
	const c = await payload.create({
		collection: 'conversations',
		overrideAccess: true,
		data: {
			key: `${o.channel ?? 'messenger'}:${externalId}`,
			channel: o.channel ?? 'messenger',
			externalId,
			status: o.status ?? 'bot',
			botPausedUntil: o.pausedUntil ? o.pausedUntil.toISOString() : null,
		},
	})
	created.push(c.id)
	const inboundAt = ago(o.inboundAgo ?? 4 * HOUR)
	if (o.last !== 'none') {
		await addMessage(payload, { conversation: c.id, sender: 'customer', text: 'Còn hàng không shop?', sentAt: inboundAt, externalId: uid() })
		if (o.last === 'bot') {
			await addMessage(payload, { conversation: c.id, sender: 'bot', text: 'Dạ còn ạ', sentAt: ago(HOUR), externalId: uid() })
		}
		if (o.botFailed) {
			await addMessage(payload, { conversation: c.id, sender: 'bot', text: 'Dạ còn ạ', sentAt: ago(HOUR), externalId: uid(), error: 'lỗi gửi' })
		}
	}
	await payload.update({ collection: 'conversations', id: c.id, overrideAccess: true, data: { lastInboundAt: inboundAt.toISOString() } })
	return c.id
}

const makeReq = (auth?: string) =>
	Object.assign(new Request('http://localhost/api/cron/inbox-morning', { headers: auth ? { authorization: auth } : {} }), {
		payload, context: {}, routeParams: {},
	}) as unknown as PayloadRequest

describe('cron 5 giờ sáng', () => {
	beforeAll(async () => {
		payload = await getPayload({ config })
	})

	afterAll(async () => {
		if (!created.length) return
		await payload.delete({ collection: 'inbox-messages', overrideAccess: true, where: { conversation: { in: created } } })
		await payload.delete({ collection: 'conversations', overrideAccess: true, where: { id: { in: created } } })
	})

	it('tìm tin chưa trả lời', async () => {
		const night = await conv({ last: 'customer', inboundAgo: 4 * HOUR }) // 1 giờ sáng giờ Việt Nam
		const comment = await conv({ channel: 'comment', last: 'customer' })
		const pausedPast = await conv({ last: 'customer', pausedUntil: ago(HOUR) })
		const answered = await conv({ last: 'bot' })
		const waiting = await conv({ last: 'customer', status: 'waiting' })
		const paused = await conv({ last: 'customer', pausedUntil: new Date(NOW.getTime() + HOUR) })
		const old = await conv({ last: 'customer', inboundAgo: 25 * HOUR })
		const failedBot = await conv({ last: 'customer', botFailed: true })
		// Tin từ 0:00 giờ Việt Nam hôm nay mới tính: 9:05 hôm qua (19 giờ 55 phút trước 5:00) đã quá giờ bot đáng lẽ trả lời.
		const yesterday = await conv({ last: 'customer', inboundAgo: 19 * HOUR + 55 * 60_000 })
		const lateEvening = await conv({ last: 'customer', inboundAgo: 5 * HOUR + 60_000 }) // 23:59 hôm qua
		const midnight = await conv({ last: 'customer', inboundAgo: 5 * HOUR }) // 0:00 hôm nay
		const found = await findUnanswered(payload, NOW, 100)
		for (const id of [night, comment, pausedPast, failedBot, midnight]) expect(found).toContain(id)
		for (const id of [answered, waiting, paused, old, yesterday, lateEvening]) expect(found).not.toContain(id)
	})

	it('findUnanswered mới trước và tối đa limit', async () => {
		const older = await conv({ last: 'customer', inboundAgo: 4.5 * HOUR })
		const newer = await conv({ last: 'customer', inboundAgo: 1 * HOUR })
		const found = await findUnanswered(payload, NOW, 100)
		expect(found.indexOf(newer)).toBeLessThan(found.indexOf(older))
		expect(await findUnanswered(payload, NOW, 1)).toHaveLength(1)
		expect((await findUnanswered(payload, NOW, 1))[0]).toBe(newer)
	})

	const ep = (o: { secret?: string | undefined; runBot?: ReturnType<typeof vi.fn> }) =>
		createInboxMorningEndpoint({
			runBot: (o.runBot ?? vi.fn(async () => 'replied')) as never,
			cronSecret: () => ('secret' in o ? o.secret : 'bi-mat'),
			now: () => NOW,
		})

	it('thiếu khóa thì 503', async () => {
		const runBot = vi.fn(async () => 'replied')
		const res = await ep({ secret: undefined, runBot }).handler(makeReq('Bearer bi-mat'))
		expect(res.status).toBe(503)
		expect(runBot).not.toHaveBeenCalled()
	})

	it('sai khóa thì 401', async () => {
		const runBot = vi.fn(async () => 'replied')
		for (const h of [undefined, 'Bearer sai', 'bi-mat', 'Bearer bi-mat-dai-hon']) {
			expect((await ep({ runBot }).handler(makeReq(h))).status).toBe(401)
		}
		expect(runBot).not.toHaveBeenCalled()
	})

	it('chạy bot cho từng hội thoại', async () => {
		const mine = [await conv({ last: 'customer', inboundAgo: 2 * HOUR }), await conv({ last: 'customer', inboundAgo: 3 * HOUR })]
		const calls: number[] = []
		const runBot = vi.fn(async (_p: Payload, id: number) => {
			calls.push(id)
			if (id === mine[1]) throw new Error('hỏng')
			return 'replied'
		})
		const res = await ep({ runBot }).handler(makeReq('Bearer bi-mat'))
		expect(res.status).toBe(200)
		const body = (await res.json()) as { checked: number; outcomes: Record<string, string> }
		expect(calls.length).toBeLessThanOrEqual(8)
		expect(body.checked).toBe(calls.length)
		for (const id of mine) expect(calls).toContain(id)
		expect(body.outcomes[mine[0]]).toBe('replied')
		expect(body.outcomes[mine[1]]).toBe('error')
		expect(calls).toEqual(await findUnanswered(payload, NOW, 8))
	})
})
