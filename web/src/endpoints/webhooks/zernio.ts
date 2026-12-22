import { after } from 'next/server'
import type { Endpoint, Payload } from 'payload'

import { defaultRunDeps, runBot } from '@/lib/inbox/bot/run'
import { ingestEvent } from '@/lib/inbox/ingest'
import { parseZernioEvent, verifyZernioSignature } from '@/lib/inbox/social/zernio'
import { json } from '../shared'

type Deps = {
	runBot: (payload: Payload, conversationId: number) => Promise<unknown>
	secret: () => string | undefined
	accountId: () => string | undefined
	now: () => Date
}

export function createZernioWebhookEndpoint(deps: Deps): Endpoint {
	return {
		path: '/webhooks/zernio',
		method: 'post',
		handler: async (req) => {
			const secret = deps.secret()
			if (!secret) {
				console.error('[zernio webhook] chưa cấu hình khóa ký, từ chối mọi request')
				return json({ error: 'not_configured' }, 503)
			}
			// Không có mã tài khoản fanpage thì không lọc được tài khoản khác của cùng team Zernio: từ chối như thiếu khóa ký.
			const expectedAccount = deps.accountId()
			if (!expectedAccount) {
				console.error('[zernio webhook] chưa cấu hình ZERNIO_ACCOUNT_ID, từ chối mọi request')
				return json({ error: 'not_configured' }, 503)
			}

			const rawBody = await req.text!()
			const ok = verifyZernioSignature({
				id: req.headers.get('webhook-id'),
				timestamp: req.headers.get('webhook-timestamp'),
				signature: req.headers.get('webhook-signature'),
				rawBody,
				secret,
				now: deps.now(),
			})
			if (!ok) return json({ error: 'bad_signature' }, 401)

			let parsed: unknown
			try {
				parsed = JSON.parse(rawBody)
			} catch {
				return json({ error: 'bad_request' }, 400)
			}
			const ev = parseZernioEvent(parsed)
			if (!ev || ev.accountId !== expectedAccount) return json({ ok: true, ignored: true })

			let result
			try {
				result = await ingestEvent(req.payload, ev, deps.now())
			} catch (e) {
				console.error('[zernio webhook] lỗi khi lưu sự kiện', e instanceof Error ? e.message : 'unknown')
				return json({ error: 'ingest_failed' }, 500)
			}

			if ('conversationId' in result && result.runBot) {
				const { conversationId } = result
				after(() =>
					deps.runBot(req.payload, conversationId).catch((e) => {
						console.error('[zernio webhook] bot lỗi', e instanceof Error ? e.message : 'unknown')
					}),
				)
			}
			return json({ ok: true })
		},
	}
}

export const zernioWebhookEndpoint: Endpoint = createZernioWebhookEndpoint({
	runBot: (p, id) => runBot(p, id, defaultRunDeps(p)),
	secret: () => process.env.ZERNIO_WEBHOOK_SECRET,
	accountId: () => process.env.ZERNIO_ACCOUNT_ID,
	now: () => new Date(),
})
