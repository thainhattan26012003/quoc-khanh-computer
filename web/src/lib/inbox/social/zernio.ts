import { createHmac, timingSafeEqual } from 'node:crypto'

import { SocialApiError, type InboxEvent, type SocialApi, type SocialErrorKind } from './types'

const TOLERANCE_SECONDS = 300
const DEFAULT_BASE = 'https://api.zernio.com/v2'

export function verifyZernioSignature(i: {
	id: string | null
	timestamp: string | null
	signature: string | null
	rawBody: string
	secret: string
	now: Date
}): boolean {
	if (!i.id || !i.timestamp || !i.signature || !i.secret) return false
	const ts = Number(i.timestamp)
	if (!Number.isFinite(ts)) return false
	if (Math.abs(Math.floor(i.now.getTime() / 1000) - ts) > TOLERANCE_SECONDS) return false
	const key = Buffer.from(i.secret.replace(/^whsec_/, ''), 'base64')
	const expected = createHmac('sha256', key).update(`${i.id}.${i.timestamp}.${i.rawBody}`).digest()
	for (const part of i.signature.split(' ')) {
		const [version, value] = part.split(',')
		if (version !== 'v1' || !value) continue
		const got = Buffer.from(value, 'base64')
		if (got.length === expected.length && timingSafeEqual(got, expected)) return true
	}
	return false
}

type Rec = Record<string, unknown>
const rec = (v: unknown): Rec | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : null)
const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)
const date = (v: unknown): Date => {
	const d = typeof v === 'string' ? new Date(v) : null
	return d && !Number.isNaN(d.getTime()) ? d : new Date()
}

export function parseZernioEvent(body: unknown): InboxEvent | null {
	const env = rec(body)
	if (!env || env.test === true) return null
	const type = env.type
	const eventId = str(env.id)
	const data = rec(env.data)
	const obj = rec(data?.object)
	if (!eventId || !data || !obj) return null
	const truncated = env.dataTruncated === true
	const isMessage = type === 'message.received' || type === 'message.sent'
	// Sự kiện bị cắt chỉ giữ id, type, conversationId, accountId: không có platform.
	if (!(truncated && isMessage) && obj.platform !== 'facebook') return null

	if (isMessage) {
		const conv = rec(data.conversation)
		const conversationExternalId = str(conv?.id) ?? (truncated ? str(obj.conversationId) : null)
		const accountId = str(obj.accountId)
		const messageExternalId = str(obj.id)
		if (!conversationExternalId || !accountId || !messageExternalId) return null
		const customerId = str(conv?.participantId)
		const at = date(obj.createdAt ?? env.createdAt)
		if (truncated && type === 'message.sent') {
			return { type: 'message_out', eventId, accountId, conversationExternalId, customerId, messageExternalId, text: null, sentVia: null, at }
		}
		if (type === 'message.sent') {
			return { type: 'message_out', eventId, accountId, conversationExternalId, customerId, messageExternalId, text: str(obj.message), sentVia: str(obj.sentVia), at }
		}
		if (truncated) {
			return { type: 'message_in', eventId, accountId, conversationExternalId, customerId, customerName: null, messageExternalId, text: null, hasAttachment: false, at }
		}
		return {
			type: 'message_in', eventId, accountId, conversationExternalId, customerId,
			customerName: str(obj.senderName), messageExternalId, text: str(obj.message),
			hasAttachment: Array.isArray(obj.attachments) && obj.attachments.length > 0, at,
		}
	}

	if (type === 'comment.received') {
		const commentId = str(obj.id)
		const from = rec(obj.from)
		const post = rec(data.post)
		const authorId = str(from?.id)
		const platformPostId = str(post?.platformPostId)
		if (!commentId || !authorId || !platformPostId) return null
		const accountId = commentId.split(':')[0]
		if (!accountId) return null
		return {
			type: 'comment', eventId, accountId, commentId, rootCommentId: str(obj.parentId) ?? commentId,
			post: { platformPostId, content: str(post?.content), permalink: str(post?.permalink) },
			authorId, authorName: str(from?.name), isOwner: from?.isOwner === true,
			text: typeof obj.message === 'string' ? obj.message : '', at: date(obj.createdTime ?? env.createdAt),
		}
	}
	return null
}

export function classifyError(status: number | null, bodyText: string, op: 'send' | 'reply' | 'private'): SocialErrorKind {
	if (status === null || status === 408 || status === 429 || status >= 500) return 'temporary'
	if (status === 403 && errorCode(bodyText) === 'message_allowance_exceeded') return 'quota'
	if (op === 'private' && status === 400) return 'private_reply_used'
	if (status >= 400 && status < 500 && (bodyText.includes('2018278') || /outside[^"]{0,40}window/i.test(bodyText))) return 'outside_window'
	return 'other'
}

function errorCode(bodyText: string): string | null {
	try {
		const e = rec(rec(JSON.parse(bodyText))?.error)
		const c = e?.code
		return typeof c === 'string' || typeof c === 'number' ? String(c) : null
	} catch {
		return null
	}
}

export function createZernioApi(o: { apiKey: string; baseUrl?: string; fetchFn?: typeof fetch }): SocialApi {
	const base = (o.baseUrl ?? DEFAULT_BASE).replace(/\/$/, '')
	const doFetch = o.fetchFn ?? fetch

	async function post(path: string, body: unknown, idempotencyKey: string, op: 'send' | 'reply' | 'private'): Promise<Rec> {
		let res: Response
		let text: string
		// Đọc thân cũng trong try: kết nối đứt hay hết giờ lúc đang đọc thân là lỗi tạm thời, gửi lại cùng khóa được.
		try {
			res = await doFetch(`${base}${path}`, {
				method: 'POST',
				headers: { Authorization: `Bearer ${o.apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
				body: JSON.stringify(body),
				signal: AbortSignal.timeout(10_000),
			})
			text = await res.text()
		} catch {
			throw new SocialApiError('temporary', null, null, 'Zernio: lỗi mạng hoặc hết giờ')
		}
		if (!res.ok) {
			throw new SocialApiError(classifyError(res.status, text, op), res.status, errorCode(text), `Zernio ${op}: HTTP ${res.status}`)
		}
		try {
			return rec(JSON.parse(text)) ?? {}
		} catch {
			return {}
		}
	}

	const need = (v: unknown, op: 'send' | 'reply' | 'private', status: number): string => {
		const s = str(v)
		if (!s) throw new SocialApiError('other', status, null, `Zernio ${op}: phản hồi thiếu id`)
		return s
	}

	return {
		async sendMessage(i) {
			const body: Rec = { conversationId: i.conversationExternalId, message: i.text }
			if (i.humanAgent) {
				body.messagingType = 'MESSAGE_TAG'
				body.messageTag = 'HUMAN_AGENT'
			}
			const r = await post('/messages', body, i.idempotencyKey, 'send')
			return { messageExternalId: need(r.messageId, 'send', 200) }
		},
		async replyToComment(i) {
			const r = await post(`/comments/${encodeURIComponent(i.commentId)}/replies`, { text: i.text }, i.idempotencyKey, 'reply')
			return { commentId: need(r.id, 'reply', 201) }
		},
		async privateReply(i) {
			const r = await post(`/comments/${encodeURIComponent(i.commentId)}/private-replies`, { text: i.text }, i.idempotencyKey, 'private')
			return { messageExternalId: need(r.messageId, 'private', 201) }
		},
	}
}
