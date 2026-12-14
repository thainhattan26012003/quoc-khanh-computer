import { describe, expect, it } from 'vitest'

import type { CategoryNode } from '@/lib/data/categories'
import { resolvePoolMax } from '@/lib/dbPool'
import { buildProductJsonLd, serializeJsonLd } from '@/lib/domain/productJsonLd'
import { addRecent, parseRecent } from '@/lib/domain/recentSearches'
import { flattenCategories, matchCategories } from '@/lib/domain/searchCategories'

const base = { name: 'Chuột G304', sku: 'MOU-002', brand: 'Logitech', images: ['https://x/a.jpg'], description: null, price: 690000, stockStatus: 'in_stock' as const, url: 'https://x/san-pham/g304' }

describe('buildProductJsonLd', () => {
  it('has price, VND and availability', () => {
    const ld = buildProductJsonLd(base) as { offers: Record<string, unknown>; brand: { name: string } }
    expect(ld.offers).toMatchObject({ price: 690000, priceCurrency: 'VND', availability: 'https://schema.org/InStock' })
    expect(ld.brand.name).toBe('Logitech')
  })
  it('omits price when null and maps preorder / out of stock', () => {
    const a = buildProductJsonLd({ ...base, price: null, stockStatus: 'preorder' }) as { offers: Record<string, unknown> }
    expect('price' in a.offers).toBe(false)
    expect(a.offers.availability).toBe('https://schema.org/PreOrder')
    const b = buildProductJsonLd({ ...base, stockStatus: 'out_of_stock' }) as { offers: Record<string, unknown> }
    expect(b.offers.availability).toBe('https://schema.org/OutOfStock')
  })
  it('omits image and brand when absent', () => {
    const ld = buildProductJsonLd({ ...base, images: [], brand: null })
    expect('image' in ld).toBe(false)
    expect('brand' in ld).toBe(false)
  })
  it('escapes < in the serialized output', () => {
    const s = serializeJsonLd({ name: '</script><b>' })
    expect(s).not.toContain('<')
    expect(JSON.parse(s).name).toBe('</script><b>')
  })
})

describe('recent searches', () => {
  it('puts newest first, de-duplicates case-insensitively, caps at 5', () => {
    let l: string[] = []
    for (const q of ['a', 'b', 'c', 'd', 'e', 'f']) l = addRecent(l, q)
    expect(l).toEqual(['f', 'e', 'd', 'c', 'b'])
    expect(addRecent(l, 'D')).toEqual(['D', 'f', 'e', 'c', 'b'])
  })
  it('ignores blank queries and survives bad storage', () => {
    expect(addRecent(['x'], '   ')).toEqual(['x'])
    expect(parseRecent('not json')).toEqual([])
    expect(parseRecent('{"a":1}')).toEqual([])
    expect(parseRecent(null)).toEqual([])
    expect(parseRecent('["a",1,"",  "b"]')).toEqual(['a', 'b'])
  })
})

describe('matchCategories', () => {
  const node = (name: string, slug: string, children: CategoryNode[] = []): CategoryNode => ({
    id: slug, name, slug, theme: 'light', order: 0, children, topBrands: [], filterDefinitions: [],
  })
  const cats = flattenCategories([node('Chuột', 'chuot', [node('Chuột gaming', 'chuot-gaming')]), node('Laptop', 'laptop')])
  it('flattens with full hrefs', () => {
    expect(cats.map((c) => c.href)).toEqual(['/chuot', '/chuot/chuot-gaming', '/laptop'])
  })
  it('matches without accents and caps at limit', () => {
    expect(matchCategories(cats, 'chuot').map((c) => c.name)).toEqual(['Chuột', 'Chuột gaming'])
    expect(matchCategories(cats, 'chuot', 1)).toHaveLength(1)
    expect(matchCategories(cats, '')).toEqual([])
    expect(matchCategories(cats, 'xyz')).toEqual([])
  })
})

describe('resolvePoolMax', () => {
  it('defaults to 10 and parses integers', () => {
    expect(resolvePoolMax(undefined)).toBe(10)
    expect(resolvePoolMax('')).toBe(10)
    expect(resolvePoolMax('abc')).toBe(10)
    expect(resolvePoolMax('5')).toBe(5)
    expect(resolvePoolMax('3.9')).toBe(3)
  })
  it('clamps to at least 1', () => {
    expect(resolvePoolMax('-4')).toBe(1)
    expect(resolvePoolMax('0')).toBe(1)
  })
})
