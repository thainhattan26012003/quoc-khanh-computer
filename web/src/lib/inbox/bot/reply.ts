import type Anthropic from '@anthropic-ai/sdk'

import type { Channel } from '../types'

import { requestExtras } from './client'
import type { BotProduct } from './products'
import { buildSystemPrompt } from './prompt'
import type { ShopInfo } from './shop'
import { toolsFor } from './tools'

export type BotTurn = { role: 'customer' | 'shop'; text: string }
export type BotDecision =
	| { kind: 'reply'; text: string }
	| { kind: 'handoff'; reason: string }
	| { kind: 'private_reply'; publicText: string; privateText: string }
	| { kind: 'skip' }
export type BetaCreateParams = Anthropic.Beta.MessageCreateParamsNonStreaming
export type CreateMessage = (params: BetaCreateParams) => Promise<Anthropic.Beta.BetaMessage>
export type ReplyDeps = { createMessage: CreateMessage; searchProducts: (q: string) => Promise<BotProduct[]>; model: string; nowMs?: () => number }

const MAX_CALLS = 4
const MAX_MS = 15_000
const MAX_TURNS = 20
const MAX_REPLY = 1000

const handoff = (reason: string): BotDecision => ({ kind: 'handoff', reason })
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

function toMessages(turns: BotTurn[]): Anthropic.Beta.BetaMessageParam[] {
	const kept = turns.filter((t) => t.text.trim()).slice(-MAX_TURNS)
	const first = kept.findIndex((t) => t.role === 'customer')
	return (first < 0 ? [] : kept.slice(first)).map((t) => ({ role: t.role === 'customer' ? ('user' as const) : ('assistant' as const), content: t.text }))
}

export async function generateReply(
	i: { channel: Channel; turns: BotTurn[]; shop: ShopInfo; post?: { content: string | null } },
	deps: ReplyDeps,
): Promise<BotDecision> {
	const now = deps.nowMs ?? Date.now
	const start = now()
	const system = buildSystemPrompt(i.channel, i.shop, i.post)
	const tools = toolsFor(i.channel)
	const messages = toMessages(i.turns)
	if (!messages.length) return handoff('khong_co_cau_tra_loi')

	for (let call = 0; call < MAX_CALLS; call++) {
		if (now() - start >= MAX_MS) return handoff('het_gio')
		const res = await deps.createMessage({
			model: deps.model,
			max_tokens: 4000,
			system,
			messages,
			tools,
			output_config: { effort: 'low' },
			...requestExtras(deps.model),
		})

		if (res.stop_reason === 'tool_use') {
			const uses = res.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use')
			const input = (b: Anthropic.Beta.BetaToolUseBlock) => (b.input ?? {}) as Record<string, unknown>
			const hand = uses.find((b) => b.name === 'hand_off')
			if (hand) return handoff(str(input(hand).reason) || 'khac')
			const pr = uses.find((b) => b.name === 'private_reply')
			if (pr) return { kind: 'private_reply', publicText: str(input(pr).public_text), privateText: str(input(pr).private_text) }
			if (uses.some((b) => b.name === 'skip')) return { kind: 'skip' }

			const results: Anthropic.Beta.BetaToolResultBlockParam[] = []
			for (const u of uses) {
				let content: string
				if (u.name === 'search_products') {
					const found = await deps.searchProducts(str(input(u).query))
					const q = str(input(u).query)
					content = found.length
						? JSON.stringify(found)
						: JSON.stringify({ found: 0, searchUrl: `${i.shop.siteUrl}/tim-kiem?q=${encodeURIComponent(q)}` })
				} else if (u.name === 'shop_info') {
					const { brandName, address, hotline, openingHours } = i.shop
					content = JSON.stringify({ brandName, address, hotline, openingHours })
				} else content = 'Công cụ không tồn tại.'
				results.push({ type: 'tool_result', tool_use_id: u.id, content })
			}
			messages.push({ role: 'assistant', content: res.content as Anthropic.Beta.BetaContentBlockParam[] })
			messages.push({ role: 'user', content: results })
			continue
		}

		if (res.stop_reason === 'end_turn') {
			const text = res.content
				.flatMap((b) => (b.type === 'text' ? [b.text] : []))
				.join('')
				.replace(/\*/g, '')
				.trim()
				.slice(0, MAX_REPLY)
			return text ? { kind: 'reply', text } : handoff('khong_co_cau_tra_loi')
		}
		if (res.stop_reason === 'refusal') return handoff('tu_choi')
		if (res.stop_reason === 'max_tokens') return handoff('qua_dai')
		return handoff('khac')
	}
	return handoff('qua_nhieu_buoc')
}
