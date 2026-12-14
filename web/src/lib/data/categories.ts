import { cacheLife, cacheTag } from 'next/cache'

import type { FilterDefinition } from '@/lib/domain/types'

import { getPublicPayload } from './payload'
import { mediaUrl } from './productsRead'

export type CategoryNode = {
  id: string
  name: string
  slug: string
  theme: 'light' | 'dark'
  order: number
  image?: string | null
  children: CategoryNode[]
  /** Brands with the most published products in this top-level category (mega menu). */
  topBrands: { name: string; slug: string }[]
  filterDefinitions: FilterDefinition[]
}

const relId = (v: unknown): string | null => {
  if (v == null) return null
  if (typeof v === 'object') return String((v as { id: number | string }).id)
  return String(v)
}

/** Top-level categories ordered by `order`, children nested. A dark theme never affects the header. */
export async function getCategoryTree(): Promise<CategoryNode[]> {
  'use cache'
  cacheLife('max')
  cacheTag('products')
  const payload = await getPublicPayload()
  const [cats, brands, prods] = await Promise.all([
    payload.find({ collection: 'categories', sort: 'order', limit: 0, pagination: false, depth: 1, overrideAccess: false }),
    payload.find({ collection: 'brands', limit: 0, pagination: false, depth: 0, overrideAccess: false, select: { name: true, slug: true } }),
    payload.find({
      collection: 'products',
      limit: 0,
      pagination: false,
      depth: 0,
      overrideAccess: false,
      select: { category: true, brand: true },
    }),
  ])

  const nodes = new Map<string, CategoryNode>()
  for (const c of cats.docs) {
    nodes.set(String(c.id), {
      id: String(c.id),
      name: c.name,
      slug: c.slug ?? '',
      theme: c.theme === 'dark' ? 'dark' : 'light',
      order: c.order ?? 0,
      image: mediaUrl(c.image),
      children: [],
      topBrands: [],
      filterDefinitions: (c.filterDefinitions ?? []).map((d) => ({
        key: d.key,
        label: d.label,
        kind: d.kind === 'range' ? 'range' : 'enum',
        ...(d.unit ? { unit: d.unit } : {}),
      })),
    })
  }
  const parentOf = new Map<string, string | null>()
  const roots: CategoryNode[] = []
  for (const c of cats.docs) {
    const node = nodes.get(String(c.id))!
    const pid = relId(c.parent)
    parentOf.set(node.id, pid)
    const parent = pid ? nodes.get(pid) : undefined
    if (parent) parent.children.push(node)
    else roots.push(node)
  }
  const byOrder = (a: CategoryNode, b: CategoryNode) => a.order - b.order || a.name.localeCompare(b.name, 'vi')
  roots.sort(byOrder)
  for (const n of nodes.values()) n.children.sort(byOrder)

  const rootOf = (id: string): string => {
    let cur = id
    for (let i = 0; i < 10; i++) {
      const p = parentOf.get(cur)
      if (!p || !nodes.has(p)) return cur
      cur = p
    }
    return cur
  }
  const brandById = new Map(brands.docs.map((b) => [String(b.id), b]))
  const counts = new Map<string, Map<string, number>>()
  for (const p of prods.docs) {
    const cid = relId(p.category)
    const bid = relId(p.brand)
    if (!cid || !bid || !nodes.has(cid)) continue
    const r = rootOf(cid)
    const m = counts.get(r) ?? new Map<string, number>()
    m.set(bid, (m.get(bid) ?? 0) + 1)
    counts.set(r, m)
  }
  for (const root of roots) {
    const m = counts.get(root.id)
    if (!m) continue
    root.topBrands = [...m]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .flatMap(([bid]) => {
        const b = brandById.get(bid)
        return b?.slug ? [{ name: b.name, slug: b.slug }] : []
      })
  }
  return roots
}
