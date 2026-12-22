import type { Endpoint } from 'payload'
import { z } from 'zod'

import { hashIp } from '@/lib/inbox/ipHash'
import { defaultWebReply, handleWebChat, type WebChatDeps } from '@/lib/inbox/webChat'

import { clientIp, rateLimitedStrict } from './rateLimit'
import { fieldErrorsOf, readJson } from './shared'

const schema = z.object({
	session: z.uuid(),
	text: z.string().trim().min(1, 'Vui lòng nhập câu hỏi').max(500, 'Tối đa 500 ký tự'),
})

const noStore = { 'Cache-Control': 'no-store' }
const respond = (body: unknown, status = 200) => Response.json(body, { status, headers: noStore })

type Deps = { reply: WebChatDeps['reply'] | undefined; now: () => Date }

export function createChatEndpoint(deps: Deps): Endpoint {
	return {
		path: '/chat',
		method: 'post',
		handler: async (req) => {
			const raw = await readJson(req)
			const parsed = schema.safeParse(raw)
			if (!parsed.success) return respond({ fieldErrors: fieldErrorsOf(parsed.error) }, 400)
			const { session, text } = parsed.data
			const ip = clientIp(req)

			if (
				await rateLimitedStrict(req, [
					{ kind: 'chat', key: `ip:${hashIp(ip)}`, max: 10 },
					{ kind: 'chat', key: `session:${session}`, max: 10 },
				])
			) {
				return respond({ error: 'rate_limited' }, 429)
			}

			const reply = deps.reply ?? defaultWebReply(req.payload)
			return respond(await handleWebChat(req.payload, { session, text, ip }, { reply, now: deps.now() }))
		},
	}
}

export const chatEndpoint: Endpoint = createChatEndpoint({ reply: undefined, now: () => new Date() })
