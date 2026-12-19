import { cacheLife, cacheTag } from 'next/cache'

import { normalizeIds, PRODUCT_ID } from '@/lib/domain/ids'
import type { ListingProduct, SearchItem } from '@/lib/domain/types'
import type { Product } from '@/payload-types'

import { getPublicPayload } from './payload'
import { asObj, findPublishedByIds, imageUrl, productImageUrls, toListingProduct } from './productsRead'

export { productImageUrls, toListingProduct }

/** Products of a category and all its descendants (published only, via access rules). */
export async function getListingProducts(categorySlug: string): Promise<ListingProduct[]> {
  'use cache'
  cacheLife('max')
  cacheTag('products')
  const payload = await getPublicPayload()
  const cats = await payload.find({
    collection: 'categories',
    limit: 0,
    pagination: false,
    depth: 0,
    overrideAccess: false,
    select: { slug: true, parent: true },
  })
  const root = cats.docs.find((c) => c.slug === categorySlug)
  if (!root) return []
  const childrenOf = new Map<string, (number | string)[]>()
  for (const c of cats.docs) {
    const pid = c.parent == null ? null : String(typeof c.parent === 'object' ? c.parent.id : c.parent)
    if (!pid) continue
    childrenOf.set(pid, [...(childrenOf.get(pid) ?? []), c.id])
  }
  const ids: (number | string)[] = []
  const seen = new Set<string>()
  const walk = (id: number | string) => {
    if (seen.has(String(id))) return
    seen.add(String(id))
    ids.push(id)
    for (const k of childrenOf.get(String(id)) ?? []) walk(k)
  }
  walk(root.id)
  const r = await payload.find({
    collection: 'products',
    where: { category: { in: ids } },
    limit: 0,
    pagination: false,
    depth: 1,
    overrideAccess: false,
  })
  return r.docs.map(toListingProduct)
}

/** slug -> display name for every brand; the listing filter shows names, products carry slugs. */
export async function getBrandNames(): Promise<Record<string, string>> {
  'use cache'
  cacheLife('max')
  cacheTag('products')
  const payload = await getPublicPayload()
  const r = await payload.find({
    collection: 'brands',
    limit: 0,
    pagination: false,
    depth: 0,
    overrideAccess: false,
    select: { name: true, slug: true },
  })
  return Object.fromEntries(r.docs.flatMap((b) => (b.slug ? [[b.slug, b.name]] : [])))
}

/**
 * Cached read for display (search results etc.). Product edits revalidate the 'products' tag with expire 0, so a stale
 * price is never served; callers that must see the live price (pre-submit check) use getCartItemsFresh instead.
 * Only published products come back; unknown or draft ids are silently absent.
 */
export async function getProductsByIds(ids: string[]): Promise<ListingProduct[]> {
  'use cache'
  cacheLife('max')
  cacheTag('products')
  return findPublishedByIds(normalizeIds(ids))
}

/** Up to 3 published products for the compare page, with their full spec table. Garbage ids are dropped. */
export async function getCompareProducts(
  ids: string[],
): Promise<(ListingProduct & { specTable: { label: string; value: string }[] })[]> {
  'use cache'
  cacheLife('max')
  cacheTag('products')
  // Keep the order of the URL (normalizeIds would sort). 9 digits max: a longer number would overflow the integer id column.
  const wanted = [...new Set(ids.map((i) => i.trim()).filter((i) => PRODUCT_ID.test(i)))].slice(0, 3)
  if (wanted.length === 0) return []
  const payload = await getPublicPayload()
  const r = await payload.find({
    collection: 'products',
    where: { id: { in: wanted } },
    limit: wanted.length,
    pagination: false,
    depth: 1,
    overrideAccess: false,
  })
  const byId = new Map(r.docs.map((p) => [String(p.id), p]))
  return wanted.flatMap((id) => {
    const p = byId.get(id)
    return p ? [{ ...toListingProduct(p), specTable: (p.specTable ?? []).map(({ label, value }) => ({ label, value })) }] : []
  })
}

export async function getProductBySlug(slug: string): Promise<Product | null> {
  'use cache'
  cacheLife('max')
  cacheTag('products', `product:${slug}`)
  const payload = await getPublicPayload()
  const r = await payload.find({
    collection: 'products',
    where: { slug: { equals: slug } },
    limit: 1,
    depth: 2,
    overrideAccess: false,
  })
  return r.docs[0] ?? null
}

export async function getSearchItems(): Promise<SearchItem[]> {
  'use cache'
  cacheLife('max')
  cacheTag('products')
  const payload = await getPublicPayload()
  const r = await payload.find({
    collection: 'products',
    limit: 0,
    pagination: false,
    depth: 1,
    overrideAccess: false,
  })
  return r.docs.map((p) => ({
    id: String(p.id),
    slug: p.slug ?? '',
    name: p.name,
    brand: asObj<{ name?: string }>(p.brand)?.name ?? '',
    categoryName: asObj<{ name?: string }>(p.category)?.name ?? '',
    price: p.contactForPrice ? null : (p.price ?? null),
    image: imageUrl(p),
  }))
}
