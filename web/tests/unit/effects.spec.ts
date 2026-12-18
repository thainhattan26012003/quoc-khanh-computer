import { describe, expect, it } from 'vitest'

import { isDeal, peekChips, pickDeals, saleEndsLabel, savingOf } from '@/lib/domain/effects'
import type { ListingProduct } from '@/lib/domain/types'

const mk = (over: Partial<ListingProduct> = {}): ListingProduct => ({
  id: 'x',
  slug: 'x',
  name: 'X',
  brand: '',
  image: null,
  images: [],
  warrantyMonths: null,
  peek: [],
  saleEndsAt: null,
  shortSpecs: '',
  price: 900,
  compareAtPrice: 1000,
  badges: [],
  stockStatus: 'in_stock',
  attrs: {},
  soldCount: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  ...over,
})

describe('peekChips', () => {
  it('skips values already in shortSpecs and keeps two chips', () => {
    const rows = [
      { label: 'Chiều dài', value: '227mm' },
      { label: 'Nguồn khuyến nghị', value: '550W' },
      { label: 'Bộ nhớ', value: '8GB GDDR6' },
    ]
    expect(peekChips(rows, 'RTX 4060 · 8GB GDDR6')).toEqual(['Chiều dài 227mm', 'Nguồn khuyến nghị 550W'])
  })
  it('compares case-insensitively', () => {
    expect(peekChips([{ label: 'Bộ nhớ', value: '8gb gddr6' }], 'RTX · 8GB GDDR6')).toEqual([])
  })
  it('falls back to the bare value when label+value is too long, drops when both are', () => {
    const long = 'Nguồn khuyến nghị' // 17 chars; with a 10-char value = 28 > 24
    expect(peekChips([{ label: long, value: '1234567890' }], '')).toEqual(['1234567890'])
    expect(peekChips([{ label: 'Mô tả', value: 'x'.repeat(30) }], '')).toEqual([])
  })
  it('returns [] for no rows', () => {
    expect(peekChips([], 'abc')).toEqual([])
  })
})

describe('savingOf', () => {
  it('is the positive difference, else 0', () => {
    expect(savingOf({ price: 900, compareAtPrice: 1000 })).toBe(100)
    expect(savingOf({ price: 1000, compareAtPrice: 1000 })).toBe(0)
    expect(savingOf({ price: null, compareAtPrice: 1000 })).toBe(0)
    expect(savingOf({ price: 900, compareAtPrice: null })).toBe(0)
  })
})

describe('isDeal', () => {
  it('needs a real saving and something orderable (preorder counts)', () => {
    expect(isDeal(mk())).toBe(true)
    expect(isDeal(mk({ stockStatus: 'preorder' }))).toBe(true)
    expect(isDeal(mk({ stockStatus: 'out_of_stock' }))).toBe(false)
    expect(isDeal(mk({ price: null }))).toBe(false)
    expect(isDeal(mk({ price: 1000, compareAtPrice: 1000 }))).toBe(false)
  })
})

describe('pickDeals', () => {
  it('drops contact-for-price, no real discount and out-of-stock', () => {
    const out = pickDeals([
      mk({ id: 'a', price: null }),
      mk({ id: 'b', price: 1000, compareAtPrice: 1000 }),
      mk({ id: 'c', price: 1200, compareAtPrice: 1000 }),
      mk({ id: 'd', stockStatus: 'out_of_stock' }),
      mk({ id: 'e' }),
    ])
    expect(out.map((p) => p.id)).toEqual(['e'])
  })
  it('sorts by saving desc, ties by soldCount desc', () => {
    const out = pickDeals([
      mk({ id: 'small', price: 950 }),
      mk({ id: 'tieLow', price: 800, soldCount: 1 }),
      mk({ id: 'tieHigh', price: 800, soldCount: 9 }),
    ])
    expect(out.map((p) => p.id)).toEqual(['tieHigh', 'tieLow', 'small'])
  })
  it('cuts to n (default 5) and handles empty', () => {
    const many = Array.from({ length: 8 }, (_, i) => mk({ id: String(i), price: 900 - i }))
    expect(pickDeals(many)).toHaveLength(5)
    expect(pickDeals(many, 2)).toHaveLength(2)
    expect(pickDeals([])).toEqual([])
  })
})

describe('saleEndsLabel', () => {
  const iso = '2026-12-21T00:00:00.000Z'
  it('shows through the end of the day in Vietnam time', () => {
    expect(saleEndsLabel(iso, new Date('2026-12-21T16:30:00Z'))).toBe('Giá giảm đến hết 21/12')
  })
  it('hides after midnight Vietnam time', () => {
    expect(saleEndsLabel(iso, new Date('2026-12-21T17:10:00Z'))).toBeNull()
  })
  it('zero-pads and handles null', () => {
    expect(saleEndsLabel('2027-01-05T00:00:00.000Z', new Date('2026-12-20T00:00:00Z'))).toBe('Giá giảm đến hết 05/01')
    expect(saleEndsLabel(null, new Date())).toBeNull()
  })
})
