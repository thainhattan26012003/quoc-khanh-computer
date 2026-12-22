import { timingSafeEqual } from 'node:crypto'

import type { Endpoint, Payload } from 'payload'

import { defaultRunDeps, runBot, type RunOutcome } from '@/lib/inbox/bot/run'
import { findUnanswered } from '@/lib/inbox/morning'
import { json } from '../shared'

const MAX_PER_RUN = 8

type Deps = {
	runBot: (payload: Payload, id: number) => Promise<RunOutcome>
	cronSecret: () => string | undefined
	now: () => Date
}

function sameSecret(header: string | null, secret: string): boolean {
	const a = Buffer.from(header ?? '')
	const b = Buffer.from(`Bearer ${secret}`)
	return a.length === b.length && timingSafeEqual(a, b)
}

export function createInboxMorningEndpoint(deps: Deps): Endpoint {
	return {
		path: '/cron/inbox-morning',
		method: 'get',
		handler: async (req) => {
			const secret = deps.cronSecret()
			if (!secret) return json({ error: 'not_configured' }, 503)
			if (!sameSecret(req.headers.get('authorization'), secret)) return json({ error: 'unauthorized' }, 401)

			const ids = await findUnanswered(req.payload, deps.now(), MAX_PER_RUN)
			const outcomes: Record<number, RunOutcome | 'error'> = {}
			for (const id of ids) {
				try {
					outcomes[id] = await deps.runBot(req.payload, id)
				} catch (e) {
					console.error('[cron inbox-morning] bot lỗi', e instanceof Error ? e.message : 'unknown')
					outcomes[id] = 'error'
				}
			}
			return json({ checked: ids.length, outcomes })
		},
	}
}

export const inboxMorningEndpoint: Endpoint = createInboxMorningEndpoint({
	runBot: (p, id) => runBot(p, id, defaultRunDeps(p)),
	cronSecret: () => process.env.CRON_SECRET,
	now: () => new Date(),
})
