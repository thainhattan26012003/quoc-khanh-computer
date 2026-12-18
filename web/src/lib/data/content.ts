import { cacheLife, cacheTag } from 'next/cache'

import type { ListingProduct } from '@/lib/domain/types'
import type { Page, Post } from '@/payload-types'

import { findDeals, mediaUrl, toListingProduct } from './productsRead'
import { getPublicPayload } from './payload'

export type PostSummary = { id: string; title: string; slug: string; excerpt: string; cover: string | null; date: string }
export type PostFull = PostSummary & { content: Post['content'] }
export type PageFull = { title: string; slug: string; content: Page['content'] }
export type PrebuiltPc = ListingProduct & { tier: 10 | 15 | 20 | 30; parts: { label: string; value: string }[] }

export const TIERS = [10, 15, 20, 30] as const

const toSummary = (p: Post): PostSummary => ({
  id: String(p.id),
  title: p.title,
  slug: p.slug ?? '',
  excerpt: p.excerpt ?? '',
  cover: mediaUrl(p.cover),
  date: p.createdAt,
})

/** Published posts, newest first (access rules hide drafts and samples). */
export async function getPosts(limit = 0): Promise<PostSummary[]> {
  'use cache'
  cacheLife('max')
  cacheTag('posts')
  const payload = await getPublicPayload()
  const r = await payload.find({ collection: 'posts', sort: '-createdAt', limit, pagination: false, depth: 1, overrideAccess: false })
  return r.docs.filter((p) => p.slug).map(toSummary)
}

export async function getPostBySlug(slug: string): Promise<PostFull | null> {
  'use cache'
  cacheLife('max')
  cacheTag('posts')
  const payload = await getPublicPayload()
  const r = await payload.find({ collection: 'posts', where: { slug: { equals: slug } }, limit: 1, depth: 1, overrideAccess: false })
  const p = r.docs[0]
  return p ? { ...toSummary(p), content: p.content } : null
}

export async function getPageBySlug(slug: string): Promise<PageFull | null> {
  'use cache'
  cacheLife('max')
  cacheTag('settings')
  const payload = await getPublicPayload()
  const r = await payload.find({ collection: 'pages', where: { slug: { equals: slug } }, limit: 1, depth: 0, overrideAccess: false })
  const p = r.docs[0]
  return p ? { title: p.title, slug: p.slug ?? slug, content: p.content } : null
}

export async function getPageSlugs(): Promise<string[]> {
  'use cache'
  cacheLife('max')
  cacheTag('settings')
  const payload = await getPublicPayload()
  const r = await payload.find({ collection: 'pages', limit: 0, pagination: false, depth: 0, overrideAccess: false, select: { slug: true } })
  return r.docs.flatMap((d) => (d.slug ? [d.slug] : []))
}

export async function getPostSlugs(): Promise<string[]> {
  'use cache'
  cacheLife('max')
  cacheTag('posts')
  const payload = await getPublicPayload()
  const r = await payload.find({ collection: 'posts', limit: 0, pagination: false, depth: 0, overrideAccess: false, select: { slug: true } })
  return r.docs.flatMap((d) => (d.slug ? [d.slug] : []))
}

export async function getProductSlugs(): Promise<{ slug: string; updatedAt: string }[]> {
  'use cache'
  cacheLife('max')
  cacheTag('products')
  const payload = await getPublicPayload()
  const r = await payload.find({
    collection: 'products',
    limit: 0,
    pagination: false,
    depth: 0,
    overrideAccess: false,
    select: { slug: true, updatedAt: true },
  })
  return r.docs.flatMap((d) => (d.slug ? [{ slug: d.slug, updatedAt: d.updatedAt }] : []))
}

/** Best sellers (soldCount desc) and new arrivals (createdAt desc), 8 each. */
export async function getHomeFeatured(): Promise<{ best: ListingProduct[]; fresh: ListingProduct[] }> {
  'use cache'
  cacheLife('max')
  cacheTag('products')
  const payload = await getPublicPayload()
  const [best, fresh] = await Promise.all([
    payload.find({ collection: 'products', sort: ['-soldCount', '-createdAt'], limit: 8, pagination: false, depth: 1, overrideAccess: false }),
    payload.find({ collection: 'products', sort: '-createdAt', limit: 8, pagination: false, depth: 1, overrideAccess: false }),
  ])
  return { best: best.docs.map(toListingProduct), fresh: fresh.docs.map(toListingProduct) }
}

/**
 * One product photo per top-level category: the best seller that has a picture. Feeds the category tiles that have no
 * image of their own and the home hero collage, so both show real products from different shelves.
 */
export async function getCategoryCovers(groups: { id: string; ids: string[] }[]): Promise<Record<string, string>> {
  'use cache'
  cacheLife('max')
  cacheTag('products')
  const payload = await getPublicPayload()
  const found = await Promise.all(
    groups.map(async (g) => {
      const r = await payload.find({
        collection: 'products',
        where: { and: [{ category: { in: g.ids } }, { 'images.image': { exists: true } }] },
        sort: ['-soldCount', '-createdAt'],
        limit: 1,
        pagination: false,
        depth: 1,
        overrideAccess: false,
      })
      const image = r.docs[0] ? toListingProduct(r.docs[0]).image : null
      return image ? ([g.id, image] as const) : null
    }),
  )
  return Object.fromEntries(found.filter((e) => e !== null))
}

/** One prebuilt PC per price tier (best seller of the tier, in-stock first). */
export async function getPrebuiltByTier(): Promise<PrebuiltPc[]> {
  'use cache'
  cacheLife('max')
  cacheTag('products')
  const payload = await getPublicPayload()
  const r = await payload.find({
    collection: 'products',
    where: { isPrebuiltPc: { equals: true } },
    sort: ['-soldCount', 'price'],
    limit: 0,
    pagination: false,
    depth: 1,
    overrideAccess: false,
  })
  const out: PrebuiltPc[] = []
  for (const tier of TIERS) {
    const inTier = r.docs.filter((p) => p.priceTier === tier)
    const pick = inTier.find((p) => (p.stockQty ?? 0) > 0 || p.allowPreorder) ?? inTier[0]
    if (pick) out.push({ ...toListingProduct(pick), tier, parts: (pick.specTable ?? []).slice(0, 7).map(({ label, value }) => ({ label, value })) })
  }
  return out
}

/** Four products from the accent (gaming) categories, best sellers first. */
export async function getGamingProducts(categoryIds: string[]): Promise<ListingProduct[]> {
  'use cache'
  cacheLife('max')
  cacheTag('products')
  if (categoryIds.length === 0) return []
  const payload = await getPublicPayload()
  const r = await payload.find({
    collection: 'products',
    where: { category: { in: categoryIds } },
    sort: ['-soldCount', '-createdAt'],
    limit: 4,
    pagination: false,
    depth: 1,
    overrideAccess: false,
  })
  return r.docs.map(toListingProduct)
}

/** Up to 5 in-stock discounted products, biggest saving first. */
export async function getDeals(): Promise<ListingProduct[]> {
  'use cache'
  cacheLife('max')
  cacheTag('products')
  return findDeals()
}

/** Published product count per brand, biggest first; brands without products are left out. */
export async function getBrandCounts(limit = 8): Promise<{ name: string; slug: string; count: number }[]> {
  'use cache'
  cacheLife('max')
  cacheTag('products')
  const payload = await getPublicPayload()
  const [brands, prods] = await Promise.all([
    payload.find({ collection: 'brands', limit: 0, pagination: false, depth: 0, overrideAccess: false, select: { name: true, slug: true } }),
    payload.find({ collection: 'products', limit: 0, pagination: false, depth: 0, overrideAccess: false, select: { brand: true } }),
  ])
  const counts = new Map<string, number>()
  for (const p of prods.docs) {
    const id = typeof p.brand === 'object' && p.brand ? p.brand.id : p.brand
    if (id != null) counts.set(String(id), (counts.get(String(id)) ?? 0) + 1)
  }
  return brands.docs
    .map((b) => ({ name: b.name, slug: b.slug ?? '', count: counts.get(String(b.id)) ?? 0 }))
    .filter((b) => b.count > 0 && b.slug)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'vi'))
    .slice(0, limit)
}

/** Published product count per top-level category group (the group's own id plus its descendants' ids). */
export async function getCategoryCounts(groups: { id: string; ids: string[] }[]): Promise<Record<string, number>> {
  'use cache'
  cacheLife('max')
  cacheTag('products')
  const payload = await getPublicPayload()
  const found = await Promise.all(
    groups.map(async (g) => {
      const r = await payload.count({ collection: 'products', where: { category: { in: g.ids } }, overrideAccess: false })
      return [g.id, r.totalDocs] as const
    }),
  )
  return Object.fromEntries(found)
}
