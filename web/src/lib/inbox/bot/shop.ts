import type { Payload } from 'payload'

export type ShopInfo = { brandName: string; address: string; hotline: string; openingHours: string; siteUrl: string; zaloGreeting: string }

export async function loadShopInfo(payload: Payload): Promise<ShopInfo> {
	const s = await payload.findGlobal({ slug: 'site-settings', depth: 0, overrideAccess: true })
	return {
		brandName: s.brandName ?? '',
		address: s.address ?? '',
		hotline: s.hotline ?? '',
		openingHours: s.openingHours ?? '',
		siteUrl: (process.env.NEXT_PUBLIC_SITE_URL ?? '').replace(/\/+$/, ''),
		zaloGreeting: s.zaloGreeting ?? '',
	}
}
