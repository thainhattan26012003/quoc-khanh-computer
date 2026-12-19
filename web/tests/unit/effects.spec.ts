import { describe, expect, it } from 'vitest'

import { bentoLayout, cheapestBuild, dealGridLayout, isDeal, peekChips, pickDeals, saleEndsLabel, savingOf, sharedSaleEnd } from '@/lib/domain/effects'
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
  it('deals with a photo come first (the hero tile and the big card show it), then saving, then sales', () => {
    const out = pickDeals([
      mk({ id: 'bareHuge', price: 100 }),
      mk({ id: 'photoSmall', price: 950, image: '/a.webp' }),
      mk({ id: 'photoBig', price: 500, image: '/b.webp' }),
      mk({ id: 'bareSmall', price: 900, soldCount: 50 }),
    ])
    expect(out.map((p) => p.id)).toEqual(['photoBig', 'photoSmall', 'bareHuge', 'bareSmall'])
  })
  it('photo-less deals still fill the list when too few have photos', () => {
    const out = pickDeals([mk({ id: 'a', image: '/a.webp' }), mk({ id: 'b' }), mk({ id: 'c' })], 2)
    expect(out.map((p) => p.id)).toEqual(['a', 'b'])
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

describe('dealGridLayout (wide screens)', () => {
  it('0 deals: no section', () => {
    expect(dealGridLayout(0)).toBeNull()
  })
  it('5 deals: 4 columns, big card 2×2; 1–4: one row of n+1 columns', () => {
    expect(dealGridLayout(5)).toMatchObject({ cols: 4, row: false })
    expect(dealGridLayout(1)).toMatchObject({ cols: 2, row: true })
    expect(dealGridLayout(2)).toMatchObject({ cols: 3, row: true })
    expect(dealGridLayout(4)).toMatchObject({ cols: 5, row: true })
  })
  it.each([1, 2, 3, 4, 5])('%i deals leave no empty cell', (n) => {
    const { cols, row } = dealGridLayout(n)!
    const rows = row ? 1 : 2
    // The big card is 2 columns wide and `rows` tall; every other deal takes one cell.
    expect(2 * rows + (n - 1)).toBe(cols * rows)
  })
})

describe('dealGridLayout (narrow screens, two columns)', () => {
  it('the big card spans the row when the other deals pair up, otherwise it takes one cell', () => {
    expect([1, 2, 3, 4, 5].map((n) => dealGridLayout(n)!.narrowFull)).toEqual([true, false, true, false, true])
  })
  it.each([1, 2, 3, 4, 5])('%i deals leave no empty cell', (n) => {
    const { narrowFull } = dealGridLayout(n)!
    expect(((narrowFull ? 2 : 1) + (n - 1)) % 2).toBe(0)
  })
})

describe('sharedSaleEnd (head note of "Giá tốt tuần này")', () => {
  it('every deal ends on the same Vietnam day: that date', () => {
    expect(sharedSaleEnd([{ saleEndsAt: '2026-12-21T05:00:00.000Z' }, { saleEndsAt: '2026-12-21T05:00:00.000Z' }])).toBe('2026-12-21T05:00:00.000Z')
    // 12:00 and 19:00 in Vietnam: the same day, the same label.
    expect(sharedSaleEnd([{ saleEndsAt: '2026-12-21T05:00:00.000Z' }, { saleEndsAt: '2026-12-21T12:00:00.000Z' }])).toBe('2026-12-21T05:00:00.000Z')
  })
  it('dates differ, one deal has none, or a date is broken: null', () => {
    // 00:30 on the 22nd in Vietnam.
    expect(sharedSaleEnd([{ saleEndsAt: '2026-12-21T05:00:00.000Z' }, { saleEndsAt: '2026-12-21T17:30:00.000Z' }])).toBeNull()
    expect(sharedSaleEnd([{ saleEndsAt: '2026-12-21T05:00:00.000Z' }, { saleEndsAt: null }])).toBeNull()
    expect(sharedSaleEnd([{ saleEndsAt: null }, { saleEndsAt: null }])).toBeNull()
    expect(sharedSaleEnd([{ saleEndsAt: 'x' }, { saleEndsAt: 'x' }])).toBeNull()
  })
  it('no deals: null; a single deal: its own date', () => {
    expect(sharedSaleEnd([])).toBeNull()
    expect(sharedSaleEnd([{ saleEndsAt: '2026-12-21T05:00:00.000Z' }])).toBe('2026-12-21T05:00:00.000Z')
  })
})

describe('bentoLayout', () => {
  const has = (deal: boolean, build: boolean, gear: boolean) => ({ deal, build, gear })
  it('fewer than 2 tiles: null (page keeps its photo frame)', () => {
    expect(bentoLayout(has(false, false, false))).toBeNull()
    expect(bentoLayout(has(true, false, false))).toBeNull()
    expect(bentoLayout(has(false, true, false))).toBeNull()
    expect(bentoLayout(has(false, false, true))).toBeNull()
  })
  it('2 tiles: deal + one small side by side, or two small stacked', () => {
    expect(bentoLayout(has(true, true, false))).toBe('pair')
    expect(bentoLayout(has(true, false, true))).toBe('pair')
    expect(bentoLayout(has(false, true, true))).toBe('noBig')
  })
  it('3 tiles: full bento', () => {
    expect(bentoLayout(has(true, true, true))).toBe('full')
  })
})

describe('cheapestBuild', () => {
  it('cheapest priced PC; a missing photo falls back to another PC photo', () => {
    const pcs = [
      { price: 20_000_000, image: '/a.webp' },
      { price: null, image: '/b.webp' },
      { price: 9_000_000, image: null },
    ]
    expect(cheapestBuild(pcs)).toEqual({ fromPrice: 9_000_000, image: '/a.webp' })
    expect(cheapestBuild([{ price: 9_000_000, image: '/c.webp' }, ...pcs])).toEqual({ fromPrice: 9_000_000, image: '/c.webp' })
  })
  it('no PC, or no PC with a price: no tile; no photo anywhere: tile without photo', () => {
    expect(cheapestBuild([])).toBeNull()
    expect(cheapestBuild([{ price: null, image: '/b.webp' }])).toBeNull()
    expect(cheapestBuild([{ price: 9_000_000, image: null }])).toEqual({ fromPrice: 9_000_000, image: null })
  })
})
