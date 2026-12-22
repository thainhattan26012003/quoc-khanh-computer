import Anthropic from '@anthropic-ai/sdk'

import type { CreateMessage } from './reply'

export function botModel(): string {
	return process.env.BOT_MODEL || 'claude-opus-5-5'
}

/** Model của chat trên web: `BOT_MODEL_WEB`, để trống thì như Messenger và bình luận (`botModel`). */
export function webBotModel(): string {
	return process.env.BOT_MODEL_WEB || botModel()
}

export function requestExtras(model: string): { betas?: string[]; fallbacks?: 'default' } {
	return model === 'claude-opus-5-5' || model === 'claude-sonnet-5-5' ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {}
}

export function createMessageFn(): CreateMessage {
	const client = new Anthropic({ timeout: 20_000, maxRetries: 0 })
	return (params) => client.beta.messages.create(params)
}
