import Fuse from 'fuse.js'
import type { Payload } from 'payload'

import { formatVnd } from '@/lib/domain/money'
import { getStockStatus, STOCK_LABEL } from '@/lib/domain/stock'
import { stripVietnamese } from '@/lib/domain/text'

export type BotProduct = { name: string; sku: string; priceText: string; stock: 'Còn hàng' | 'Hết hàng' | 'Đặt trước'; url: string }

// Chỉ mục trong bộ nhớ, cùng tùy chọn và cách tách từ với bảng lệnh của nhân viên (localSearch.ts, mô-đun trình duyệt nên không nhập vào đây).
const INDEX_MAX_AGE_MS = 60_000

type Doc = { item: BotProduct; k0: string; k1: string }
type Cached = { at: number; fuse: Fuse<Doc> }
let cache: Cached | null = null
let loading: Promise<Cached> | null = null

function siteUrl(): string {
	return (process.env.NEXT_PUBLIC_SITE_URL ?? '').replace(/\/+$/, '')
}

async function build(payload: Payload): Promise<Cached> {
	const res = await payload.find({
		collection: 'products',
		where: { status: { equals: 'published' } },
		limit: 0,
		pagination: false,
		depth: 1,
		overrideAccess: false,
	})
	const base = siteUrl()
	const docs: Doc[] = res.docs.map((p) => {
		const brand = typeof p.brand === 'object' && p.brand ? (p.brand.name ?? '') : ''
		const priceText = p.contactForPrice || p.price == null ? 'Liên hệ' : formatVnd(p.price)
		const stock = STOCK_LABEL[getStockStatus({ stockQty: p.stockQty ?? 0, allowPreorder: Boolean(p.allowPreorder) })] as BotProduct['stock']
		return {
			item: { name: p.name, sku: p.sku ?? '', priceText, stock, url: `${base}/san-pham/${p.slug}` },
			k0: stripVietnamese(p.name),
			k1: stripVietnamese(`${p.sku ?? ''} ${brand}`),
		}
	})
	const fuse = new Fuse(docs, {
		threshold: 0.3,
		ignoreLocation: true,
		includeScore: true,
		keys: [
			{ name: 'k0', weight: 2 },
			{ name: 'k1', weight: 1 },
		],
	})
	return { at: Date.now(), fuse }
}

async function getIndex(payload: Payload): Promise<Cached> {
	if (cache && Date.now() - cache.at < INDEX_MAX_AGE_MS) return cache
	loading ??= build(payload)
		.then((c) => (cache = c))
		.finally(() => {
			loading = null
		})
	return loading
}

export async function searchProductsForBot(payload: Payload, query: string, limit = 5): Promise<BotProduct[]> {
	const tokens = stripVietnamese(query).split(' ').filter(Boolean)
	if (!tokens.length) return []
	const { fuse } = await getIndex(payload)
	const q = { $and: tokens.map((t) => ({ $or: ['k0', 'k1'].map((k) => ({ [k]: t })) })) }
	return fuse.search(q, { limit }).map((r) => r.item.item)
}
