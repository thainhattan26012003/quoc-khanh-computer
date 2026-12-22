import { sql } from '@payloadcms/db-postgres/drizzle'
import type { Payload } from 'payload'

import { dbOf } from '@/lib/inventory/ledger'
import type { InboxMessage } from '@/payload-types'

import { createMessageFn, webBotModel } from './bot/client'
import { searchProductsForBot } from './bot/products'
import { generateReply, type BotDecision, type BotTurn } from './bot/reply'
import { loadShopInfo, type ShopInfo } from './bot/shop'
import { hashIp } from './ipHash'
import { WEB_HANDOFF_TEXT, WEB_LIMIT_TEXT, WEB_NIGHT_TEXT, WEB_OFF_TEXT } from './copy'
import { addMessage, findOrCreateConversation, recentMessages, SENDING } from './store'
import { isQuietHours, vnDayStart } from './time'

/** Trần mặc định: số câu bot trả lời trên web mỗi ngày Việt Nam. */
export const WEB_DAILY_CAP = 300
const HISTORY = 20
const ZALO_QUESTIONS = 3

export type WebChatResult =
	| { kind: 'reply'; text: string }
	| { kind: 'zalo'; text: string; zaloText: string }
	| { kind: 'night' | 'limit' | 'off'; text: string }

export type WebChatDeps = { reply: (x: Parameters<typeof generateReply>[0]) => Promise<BotDecision>; now: Date }

export function defaultWebReply(payload: Payload): WebChatDeps['reply'] {
	return (i) => generateReply(i, { createMessage: createMessageFn(), searchProducts: (q) => searchProductsForBot(payload, q), model: webBotModel() })
}

/** Trần câu trả lời của bot trên web mỗi ngày Việt Nam: biến `WEB_CHAT_DAILY_CAP` (số nguyên dương). Trống hay sai thì 300. */
export function webDailyCap(raw: string | undefined = process.env.WEB_CHAT_DAILY_CAP): number {
	const v = raw?.trim() ?? ''
	return /^[1-9]\d{0,8}$/.test(v) ? Number(v) : WEB_DAILY_CAP
}

/** Tin `bot` của các hội thoại kênh web trong ngày Việt Nam chứa `now`. */
async function botRepliesToday(payload: Payload, now: Date): Promise<number> {
	const db = await dbOf({ payload })
	const start = vnDayStart(now)
	const end = new Date(start.getTime() + 24 * 3600_000)
	const res = await db.execute(sql`
		SELECT count(*)::int AS n FROM inbox_messages m
		JOIN conversations c ON c.id = m.conversation_id
		WHERE c.channel = 'web' AND m.sender = 'bot' AND m.sent_at >= ${start.toISOString()}::timestamptz AND m.sent_at < ${end.toISOString()}::timestamptz`)
	return Number((res.rows[0] as { n?: number } | undefined)?.n ?? 0)
}

export async function handleWebChat(payload: Payload, i: { session: string; text: string; ip: string }, deps: WebChatDeps): Promise<WebChatResult> {
	const { now } = deps
	const settings = await payload.findGlobal({ slug: 'site-settings', depth: 0, overrideAccess: true })
	// Khung chat chưa bật (mặc định tắt: chủ bật khi sẵn sàng) hay bot tắt cho mọi kênh: không gọi Claude.
	if (settings.webChatEnabled !== true || settings.botEnabled === false) return { kind: 'off', text: WEB_OFF_TEXT }
	if (isQuietHours(now)) return { kind: 'night', text: WEB_NIGHT_TEXT }

	const conv = await findOrCreateConversation(payload, { channel: 'web', externalId: i.session })
	if (!conv.ipHash) await payload.update({ collection: 'conversations', id: conv.id, overrideAccess: true, data: { ipHash: hashIp(i.ip) } })
	await addMessage(payload, { conversation: conv.id, sender: 'customer', text: i.text, sentAt: now })

	// Giữ chỗ trước khi gọi Claude: dòng bot đang soạn đã được đếm, nên một loạt request song song không vượt trần.
	const reserved = await addMessage(payload, { conversation: conv.id, sender: 'bot', text: null, sentAt: now, error: SENDING })
	if (reserved === 'duplicate') throw new Error('web chat: giữ chỗ trùng')
	const settle = (text: string) =>
		payload.update({ collection: 'inbox-messages', id: reserved.id, overrideAccess: true, data: { text, error: null } })

	// Chỗ giữ chỉ ở lại khi đã có quyết định của bot để ghi vào. Quá trần, hay lỗi bất kỳ trước đó: xóa, để chỗ giữ không
	// chiếm trần của ngày và không nằm mãi trong hội thoại.
	let decided = false
	let decision: BotDecision
	let history: InboxMessage[]
	let shop: ShopInfo
	try {
		if ((await botRepliesToday(payload, now)) > webDailyCap()) return { kind: 'limit', text: WEB_LIMIT_TEXT }
		history = await recentMessages(payload, conv.id, HISTORY, 'arrival')
		const turns: BotTurn[] = history
			.filter((m) => !m.error)
			.map((m) => ({ role: m.sender === 'customer' ? ('customer' as const) : ('shop' as const), text: m.text ?? '' }))
		shop = await loadShopInfo(payload)
		try {
			decision = await deps.reply({ channel: 'web', turns, shop })
		} catch (e) {
			console.error('[chat web] bot lỗi', e instanceof Error ? e.message : 'unknown')
			decision = { kind: 'handoff', reason: 'loi_bot' }
		}
		decided = true
	} finally {
		if (!decided) {
			await payload.delete({ collection: 'inbox-messages', id: reserved.id, overrideAccess: true }).catch((e: unknown) => {
				console.error('[chat web] không xóa được chỗ giữ', e instanceof Error ? e.message : 'unknown')
			})
		}
	}

	if (decision.kind === 'reply') {
		await settle(decision.text)
		return { kind: 'reply', text: decision.text }
	}

	// Khách tự chuyển sang Zalo, bố không trả lời chat web trong Hộp thư: xong, không vào huy hiệu chờ, không báo bố.
	const reason = decision.kind === 'handoff' ? decision.reason : 'khong_tra_loi_duoc'
	await payload.update({ collection: 'conversations', id: conv.id, overrideAccess: true, data: { status: 'done', handoffReason: reason } })
	await settle(WEB_HANDOFF_TEXT)
	const questions = history
		.filter((m) => m.sender === 'customer' && m.text)
		.slice(-ZALO_QUESTIONS)
		.map((m) => m.text)
		.join(' / ')
	// Lời chào Zalo để trống thì chỉ chép câu hỏi, không để dấu ". " đứng đầu.
	return { kind: 'zalo', text: WEB_HANDOFF_TEXT, zaloText: [shop.zaloGreeting.trim(), questions].filter(Boolean).join('. ') }
}
