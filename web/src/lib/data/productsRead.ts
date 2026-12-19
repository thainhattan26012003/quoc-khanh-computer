import type { Where } from 'payload'

import { peekChips, pickDeals } from '@/lib/domain/effects'
import { getStockStatus } from '@/lib/domain/stock'
import type { ListingProduct } from '@/lib/domain/types'
import type { Product } from '@/payload-types'

import { getPublicPayload } from './payload'

// Deliberately no next/cache import: everything here is an uncached read that integration tests can call directly.

export const asObj = <T extends object>(v: unknown): T | null => (v && typeof v === 'object' ? (v as T) : null)

export function mediaUrl(media: unknown): string | null {
  const m = asObj<{ url?: string | null; filename?: string | null }>(media)
  if (!m) return null
  return m.url || (m.filename ? `/api/media/file/${encodeURIComponent(m.filename)}` : null)
}

export function imageUrl(p: Product): string | null {
  return mediaUrl(p.images?.[0]?.image)
}

/** Every product image URL, in gallery order; entries that failed to populate are skipped. */
export function productImageUrls(p: Product): string[] {
  return (p.images ?? []).flatMap((i) => mediaUrl(i.image) ?? [])
}

export function toListingProduct(p: Product): ListingProduct {
  const attrs: Record<string, string | number> = {}
  for (const a of p.attrs ?? []) attrs[a.key] = a.numValue ?? a.value
  return {
    id: String(p.id),
    slug: p.slug ?? '',
    name: p.name,
    brand: asObj<{ slug?: string | null }>(p.brand)?.slug ?? '',
    image: imageUrl(p),
    images: productImageUrls(p).slice(0, 3),
    warrantyMonths: p.warrantyMonths ?? null,
    peek: peekChips(p.specTable ?? [], p.shortSpecs ?? ''),
    shortSpecs: p.shortSpecs ?? '',
    price: p.contactForPrice ? null : (p.price ?? null),
    compareAtPrice: p.compareAtPrice ?? null,
    saleEndsAt: p.saleEndsAt ?? null,
    badges: (p.badges ?? []).filter((b): b is 'hot' | 'new' => b === 'hot' || b === 'new'),
    stockStatus: getStockStatus({ stockQty: p.stockQty ?? 0, allowPreorder: Boolean(p.allowPreorder) }),
    attrs,
    soldCount: p.soldCount ?? 0,
    createdAt: p.createdAt,
  }
}

/** Published products by (already normalized) ids, straight from the database. Public access rules apply. */
export async function findPublishedByIds(ids: string[]): Promise<ListingProduct[]> {
  if (ids.length === 0) return []
  const payload = await getPublicPayload()
  const r = await payload.find({
    collection: 'products',
    where: { id: { in: ids } } as Where,
    limit: ids.length,
    pagination: false,
    depth: 1,
    overrideAccess: false,
  })
  return r.docs.map(toListingProduct)
}

/** Up to 5 in-stock products with a real discount, ordered by `pickDeals` (photo first, then saving). Public access rules apply. */
export async function findDeals(): Promise<ListingProduct[]> {
  const payload = await getPublicPayload()
  const r = await payload.find({
    collection: 'products',
    where: { and: [{ compareAtPrice: { exists: true } }, { price: { exists: true } }] } as Where,
    limit: 0,
    pagination: false,
    depth: 1,
    overrideAccess: false,
  })
  return pickDeals(r.docs.map(toListingProduct), 5)
}

/** Up to 4 published products of the given categories: those with a photo first, best sellers first within each. */
export async function findGamingProducts(categoryIds: string[], n = 4): Promise<ListingProduct[]> {
  if (categoryIds.length === 0) return []
  const payload = await getPublicPayload()
  const find = (where: Where, limit: number) =>
    payload.find({ collection: 'products', where, sort: ['-soldCount', '-createdAt'], limit, pagination: false, depth: 1, overrideAccess: false })
  const inBand: Where = { category: { in: categoryIds } }
  // An empty frame is a poor showcase: products with a photo go first, the rest only fill up.
  const pictured = (await find({ and: [inBand, { 'images.image': { exists: true } }] }, n)).docs
  const rest = pictured.length < n ? (await find({ and: [inBand, { id: { not_in: pictured.map((p) => p.id) } }] }, n - pictured.length)).docs : []
  return [...pictured, ...rest].map(toListingProduct)
}
