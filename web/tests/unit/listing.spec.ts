import { describe, expect, it } from 'vitest'

import { categoryHref, findCategoryChain, leafFilterDefs, subtreeSlugs } from '@/lib/categoryPath'
import { applyFilters, countMatches, parseFilters } from '@/lib/domain/filters'
import { cardBadges, QUICK_PRICE_RANGES } from '@/lib/domain/listingUi'
import type { CategoryNode } from '@/lib/data/categories'
import type { ListingProduct } from '@/lib/domain/types'

const n = (slug: string, children: CategoryNode[] = []): CategoryNode => ({
  id: slug,
  name: slug,
  slug,
  theme: 'light',
  order: 0,
  children,
  topBrands: [],
  filterDefinitions: [],
})

const tree = [n('laptop', [n('laptop-gaming'), n('laptop-van-phong')]), n('pc', [n('pc-gaming', [n('deep')])]), n('solo')]

describe('categoryPath', () => {
  it('builds slug-chain hrefs for any depth', () => {
    expect(categoryHref(tree[0], tree)).toBe('/laptop')
    expect(categoryHref(tree[0].children[1], tree)).toBe('/laptop/laptop-van-phong')
    expect(categoryHref(tree[1].children[0].children[0], tree)).toBe('/pc/pc-gaming/deep')
    expect(categoryHref(tree[2], tree)).toBe('/solo')
  })

  it('resolves a full chain, rejects partial, wrong, or unknown chains', () => {
    expect(findCategoryChain(tree, ['laptop', 'laptop-gaming'])?.map((c) => c.slug)).toEqual(['laptop', 'laptop-gaming'])
    expect(findCategoryChain(tree, ['laptop'])?.length).toBe(1)
    expect(findCategoryChain(tree, ['laptop-gaming'])).toBeNull()
    expect(findCategoryChain(tree, ['pc', 'laptop-gaming'])).toBeNull()
    expect(findCategoryChain(tree, ['nope'])).toBeNull()
    expect(findCategoryChain(tree, [])).toBeNull()
  })

  it('collects the subtree slugs including the node itself', () => {
    expect(subtreeSlugs(tree[1])).toEqual(['pc', 'pc-gaming', 'deep'])
    expect(subtreeSlugs(tree[2])).toEqual(['solo'])
  })

  it('only leaves offer attribute filters', () => {
    const leaf = { ...n('x'), filterDefinitions: [{ key: 'ram', label: 'RAM', kind: 'enum' as const }] }
    const parent = { ...n('p', [leaf]), filterDefinitions: [{ key: 'ram', label: 'RAM', kind: 'enum' as const }] }
    expect(leafFilterDefs(leaf)).toHaveLength(1)
    expect(leafFilterDefs(parent)).toEqual([])
  })
})

const p = (o: Partial<ListingProduct>): ListingProduct => ({
  id: '1', slug: 's', name: 'n', brand: 'b', image: null, images: [], warrantyMonths: null, peek: [], saleEndsAt: null, shortSpecs: '', price: 1000, compareAtPrice: null,
  badges: [], stockStatus: 'in_stock', attrs: {}, soldCount: 0, createdAt: '', ...o,
})

describe('cardBadges', () => {
  it('computes -x% only when compareAtPrice > price', () => {
    expect(cardBadges(p({ price: 850, compareAtPrice: 1000 }))).toEqual(['-15%'])
    expect(cardBadges(p({ price: 1000, compareAtPrice: 1000 }))).toEqual([])
    expect(cardBadges(p({ price: null, compareAtPrice: 1000 }))).toEqual([])
  })
  it('orders discount, Mới, Hot and caps at 2', () => {
    expect(cardBadges(p({ badges: ['hot', 'new'] }))).toEqual(['Mới', 'Hot'])
    expect(cardBadges(p({ price: 800, compareAtPrice: 1000, badges: ['hot', 'new'] }))).toEqual(['-20%', 'Mới'])
  })
  it('rounds the discount and never shows -0%', () => {
    expect(cardBadges(p({ price: 999, compareAtPrice: 1000 }))).toEqual([])
    expect(cardBadges(p({ price: 667, compareAtPrice: 1000 }))).toEqual(['-33%'])
  })
})

describe('QUICK_PRICE_RANGES', () => {
  it('covers five ranges in VND', () => {
    expect(QUICK_PRICE_RANGES.map((r) => r.label)).toEqual(['Dưới 5 triệu', '5–10 triệu', '10–20 triệu', '20–30 triệu', 'Trên 30 triệu'])
    expect(QUICK_PRICE_RANGES[0]).toMatchObject({ max: 5_000_000 })
    expect(QUICK_PRICE_RANGES[4]).toMatchObject({ min: 30_000_000 })
  })
})



describe('countMatches', () => {
  it('agrees with applyFilters().total and ignores page', () => {
    const ps = [
      p({ id: 'a', brand: 'asus', price: 5 }),
      p({ id: 'b', brand: 'dell', price: 7 }),
      p({ id: 'c', brand: 'asus', price: null }),
    ]
    const f = parseFilters(new URLSearchParams('brand=asus&page=3'), [])
    expect(countMatches(ps, f)).toBe(2)
    expect(countMatches(ps, f)).toBe(applyFilters(ps, { ...f, page: 1 }).total)
  })
})

import { activeChips } from '@/lib/domain/listingUi'

describe('activeChips', () => {
  const defs = [
    { key: 'ram', label: 'RAM', kind: 'enum' as const },
    { key: 'size', label: 'Màn hình', kind: 'range' as const, unit: 'inch' },
  ]
  const ctx = { brandNames: { asus: 'ASUS' }, defs }
  it('makes one chip per selection and each chip removes only itself', () => {
    const f = parseFilters(new URLSearchParams('brand=asus,dell&price=5000000-10000000&stock=1&ram=8GB,16GB&size=14-15&sort=new'), defs)
    const chips = activeChips(f, ctx)
    expect(chips.map((c) => c.label)).toEqual(['ASUS', 'dell', '5.000.000₫ – 10.000.000₫', 'Còn hàng', 'RAM: 8GB', 'RAM: 16GB', 'Màn hình: 14–15 inch'])
    expect(chips[0].next.brands).toEqual(['dell'])
    expect(chips[2].next.priceMin).toBeUndefined()
    expect(chips[4].next.attrs.ram).toEqual(['16GB'])
    expect(chips[6].next.attrs.size).toBeUndefined()
    expect(chips.every((c) => c.next.sort === 'new' && c.next.page === 1)).toBe(true)
  })
  it('drops an enum key when its last value is removed', () => {
    const f = parseFilters(new URLSearchParams('ram=8GB'), defs)
    expect(activeChips(f, ctx)[0].next.attrs).toEqual({})
  })
})

import { projectFacets } from '@/lib/domain/listingUi'

describe('projectFacets', () => {
  const prod = p({ id: 'x', name: 'secret name', slug: 'secret', brand: 'asus', price: 9, stockStatus: 'preorder', attrs: { ram: '8GB', cpu: 'i5', size: 14 } })
  it('keeps only brand, price, stock and the leaf filter keys', () => {
    const [f] = projectFacets([prod], [{ key: 'ram', label: 'RAM', kind: 'enum' }, { key: 'size', label: 'S', kind: 'range' }])
    expect(Object.keys(f).sort()).toEqual(['attrs', 'brand', 'price', 'stockStatus'])
    expect(f.attrs).toEqual({ ram: '8GB', size: 14 })
  })
  it('has empty attrs when there are no filter definitions (non-leaf)', () => {
    const [f] = projectFacets([prod], [])
    expect(f.attrs).toEqual({})
    expect(JSON.stringify(f)).not.toContain('secret')
  })
})
