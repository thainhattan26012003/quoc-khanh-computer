import { describe, expect, it } from 'vitest'
import { buildZaloOrderText, buildZaloProductText, zaloChatUrl } from '@/lib/domain/zaloText'
import { buildVietQrUrl } from '@/lib/domain/vietqr'
import { applyFilters, parseFilters, serializeFilters } from '@/lib/domain/filters'
import { createSearch } from '@/lib/domain/search'
import type { FilterDefinition, ListingFilters, ListingProduct, SearchItem } from '@/lib/domain/types'

describe('zalo text', () => {
  const order = {
    code: 'QK261213-7KQ4',
    lines: [
      { name: 'Chuột Logitech G304', qty: 1, unitPrice: 690000 },
      { name: 'Lót chuột SteelSeries QcK', qty: 2, unitPrice: 150000 },
    ],
    total: 990000,
    payment: 'cod' as const,
    customerName: 'Nguyễn Văn A',
    phone: '0905123456',
  }
  it('builds order text', () => {
    expect(buildZaloOrderText(order, 'Chào cửa hàng', 'quockhanhcomputer.vn')).toBe(
      `Chào cửa hàng, em vừa đặt đơn #QK261213-7KQ4 trên quockhanhcomputer.vn:
- 1 x Chuột Logitech G304: 690.000₫
- 2 x Lót chuột SteelSeries QcK: 300.000₫
Tổng: 990.000₫ (chưa gồm phí ship nếu có)
Thanh toán: Tiền mặt khi nhận hàng
Tên: Nguyễn Văn A · SĐT: 0905123456`,
    )
  })
  it('bank transfer label and contact-for-price line', () => {
    const t = buildZaloOrderText(
      { ...order, payment: 'bank_transfer', lines: [{ name: 'Màn hình LG', qty: 3, unitPrice: 0 }] },
      'Chào',
      'x.vn',
    )
    expect(t).toContain('- 3 x Màn hình LG: báo giá sau')
    expect(t).toContain('Thanh toán: Chuyển khoản')
  })
  it('builds product text', () => {
    expect(buildZaloProductText({ name: 'Màn hình LG 27GR75Q', price: null, url: 'https://x.vn/san-pham/lg' })).toBe(
      'Em quan tâm: Màn hình LG 27GR75Q (liên hệ báo giá)\nhttps://x.vn/san-pham/lg',
    )
    expect(buildZaloProductText({ name: 'Chuột G304', price: 690000, url: 'https://x.vn/a' })).toBe(
      'Em quan tâm: Chuột G304 - 690.000₫\nhttps://x.vn/a',
    )
  })
  it('zalo chat url', () => {
    expect(zaloChatUrl('+84 905 123 456')).toBe('https://zalo.me/0905123456')
    expect(() => zaloChatUrl('123')).toThrow('Số Zalo không hợp lệ')
  })
})

describe('vietqr', () => {
  it('builds quick link', () => {
    expect(
      buildVietQrUrl({ bankId: 'vcb', accountNo: '0123456789', accountName: 'CONG TY QUOC KHANH' }, 990000, 'QK261213-7KQ4'),
    ).toBe(
      'https://img.vietqr.io/image/vcb-0123456789-compact2.png?amount=990000&addInfo=QK261213-7KQ4&accountName=CONG%20TY%20QUOC%20KHANH',
    )
  })
})

const mk = (o: Partial<ListingProduct> & { id: string }): ListingProduct => ({
  slug: o.id,
  name: o.id,
  brand: 'asus',
  image: null,
  images: [],
  warrantyMonths: null,
  peek: [],
  saleEndsAt: null,
  shortSpecs: '',
  price: 1,
  compareAtPrice: null,
  badges: [],
  stockStatus: 'in_stock',
  attrs: {},
  soldCount: 0,
  createdAt: '2026-01-01T00:00:00Z',
  ...o,
})

const P = [
  mk({ id: 'a', brand: 'asus', price: 15000000, attrs: { ram: '16GB', refresh: 144 }, soldCount: 50, createdAt: '2026-03-01T00:00:00Z' }),
  mk({ id: 'b', brand: 'lenovo', price: 25000000, attrs: { ram: '32GB', refresh: 165 }, soldCount: 10, createdAt: '2026-05-01T00:00:00Z' }),
  mk({ id: 'c', brand: 'asus', price: 8000000, attrs: { ram: '8GB', refresh: 60 }, soldCount: 30, stockStatus: 'out_of_stock', createdAt: '2026-02-01T00:00:00Z' }),
  mk({ id: 'd', brand: 'msi', price: null, attrs: { ram: '16GB' }, soldCount: 99, stockStatus: 'preorder', createdAt: '2026-04-01T00:00:00Z' }),
  mk({ id: 'e', brand: 'lenovo', price: 12000000, attrs: { ram: '16GB', refresh: 240 }, soldCount: 20, createdAt: '2026-06-01T00:00:00Z' }),
]
const base: ListingFilters = { brands: [], inStockOnly: false, attrs: {}, sort: 'best', page: 1 }
const ids = (f: Partial<ListingFilters>) => applyFilters(P, { ...base, ...f }).items.map((p) => p.id)

describe('applyFilters', () => {
  it('filters by brand', () => {
    expect(ids({ brands: ['lenovo'] })).toEqual(['e', 'b'])
    expect(ids({ brands: ['asus', 'msi'] })).toEqual(['d', 'a', 'c'])
  })
  it('filters by price range; null price survives and sorts last', () => {
    expect(ids({ priceMin: 10000000, priceMax: 20000000, sort: 'price_asc' })).toEqual(['e', 'a', 'd'])
    expect(ids({ priceMax: 12000000, sort: 'price_asc' })).toEqual(['c', 'e', 'd'])
    expect(ids({ priceMin: 20000000 })).toEqual(['d', 'b'])
  })
  it('null price survives price filter', () => {
    expect(ids({ priceMin: 1, priceMax: 2 })).toEqual(['d'])
  })
  it('filters by enum attr', () => {
    expect(ids({ attrs: { ram: ['16GB'] } })).toEqual(['d', 'a', 'e'])
    expect(ids({ attrs: { ram: ['8GB', '32GB'] } })).toEqual(['c', 'b'])
  })
  it('filters by range attr, excluding products without the attr', () => {
    expect(ids({ attrs: { refresh: { min: 144 } } })).toEqual(['a', 'e', 'b'])
    expect(ids({ attrs: { refresh: { min: 100, max: 165 } } })).toEqual(['a', 'b'])
  })
  it('inStockOnly drops preorder and out_of_stock', () => {
    expect(ids({ inStockOnly: true })).toEqual(['a', 'e', 'b'])
  })
  it('sorts', () => {
    expect(ids({ sort: 'best' })).toEqual(['d', 'a', 'c', 'e', 'b'])
    expect(ids({ sort: 'new' })).toEqual(['e', 'b', 'd', 'a', 'c'])
    expect(ids({ sort: 'price_asc' })).toEqual(['c', 'e', 'a', 'b', 'd'])
    expect(ids({ sort: 'price_desc' })).toEqual(['b', 'a', 'e', 'c', 'd'])
  })
  it('paginates 24 per page', () => {
    const many = Array.from({ length: 30 }, (_, i) => mk({ id: `p${String(i).padStart(2, '0')}`, soldCount: 100 - i }))
    const r1 = applyFilters(many, base)
    expect(r1.total).toBe(30)
    expect(r1.items).toHaveLength(24)
    const r2 = applyFilters(many, { ...base, page: 2 })
    expect(r2.items.map((p) => p.id)).toEqual(['p24', 'p25', 'p26', 'p27', 'p28', 'p29'])
    const r3 = applyFilters(many, { ...base, page: 3 })
    expect(r3).toEqual({ items: [], total: 30 })
  })
  it('total counts after filtering', () => {
    expect(applyFilters(P, { ...base, brands: ['asus'] }).total).toBe(2)
  })
})

describe('parse/serialize filters', () => {
  const defs: FilterDefinition[] = [
    { key: 'ram', label: 'RAM', kind: 'enum' },
    { key: 'refresh', label: 'Tần số quét', kind: 'range', unit: 'Hz' },
  ]
  const parse = (s: string) => parseFilters(new URLSearchParams(s), defs)

  it('round-trips the brief string', () => {
    const s = 'brand=asus,lenovo&price=10000000-20000000&ram=16GB&sort=price_asc'
    expect(serializeFilters(parse(s))).toBe(s)
  })
  it('parses fields', () => {
    expect(parse('brand=asus,lenovo&price=-20000000&stock=1&ram=16GB,32GB&refresh=144-&sort=new&page=3&junk=1')).toEqual({
      brands: ['asus', 'lenovo'],
      priceMax: 20000000,
      inStockOnly: true,
      attrs: { ram: ['16GB', '32GB'], refresh: { min: 144 } },
      sort: 'new',
      page: 3,
    })
  })
  it('defaults and malformed input', () => {
    expect(parse('')).toEqual(base)
    expect(parse('price=abc-5&page=0&sort=weird&refresh=x-y').page).toBe(1)
    const f = parse('price=abc-5&sort=weird&refresh=x-y')
    expect(f.priceMin).toBeUndefined()
    expect(f.priceMax).toBe(5)
    expect(f.sort).toBe('best')
    expect(f.attrs.refresh).toBeUndefined()
    expect(parse('page=abc').page).toBe(1)
  })
  it('round-trips encoded values (spaces, Vietnamese)', () => {
    const defs2: FilterDefinition[] = [
      { key: 'ram', label: 'RAM', kind: 'enum' },
      { key: 'color', label: 'Màu', kind: 'enum' },
    ]
    const f: ListingFilters = { ...base, attrs: { ram: ['16 GB', '32 GB'], color: ['Đen'] } }
    const s1 = serializeFilters(f)
    const parsed = parseFilters(new URLSearchParams(s1), defs2)
    expect(parsed.attrs).toEqual({ ram: ['16 GB', '32 GB'], color: ['Đen'] })
    expect(serializeFilters(parsed)).toBe(s1)
  })
  it('serializes in stable order, omitting defaults', () => {
    expect(serializeFilters(base)).toBe('')
    expect(
      serializeFilters({
        brands: ['asus'],
        priceMax: 20000000,
        inStockOnly: true,
        attrs: { refresh: { min: 144, max: 240 }, ram: ['16GB'] },
        sort: 'price_desc',
        page: 2,
      }),
    ).toBe('brand=asus&price=-20000000&stock=1&ram=16GB&refresh=144-240&sort=price_desc&page=2')
  })
})

describe('search', () => {
  const items: SearchItem[] = [
    { id: '1', slug: 'chuot-logitech-g304', name: 'Chuột Logitech G304', brand: 'Logitech', categoryName: 'Chuột', price: 690000, image: null },
    { id: '2', slug: 'laptop-asus-vivobook-15-oled', name: 'Laptop Asus Vivobook 15 OLED', brand: 'Asus', categoryName: 'Laptop', price: 15000000, image: null },
    { id: '3', slug: 'ban-phim-akko', name: 'Bàn phím cơ Akko 3068', brand: 'Akko', categoryName: 'Bàn phím', price: 1500000, image: null },
  ]
  const search = createSearch(items)
  it('matches typos and diacritics', () => {
    expect(search('chuot logitec')[0].name).toBe('Chuột Logitech G304')
    expect(search('vivobok')[0].slug).toBe('laptop-asus-vivobook-15-oled')
  })
  it('empty or whitespace query returns []', () => {
    expect(search('')).toEqual([])
    expect(search('   ')).toEqual([])
  })
  it('respects limit', () => {
    expect(search('a', 1).length).toBeLessThanOrEqual(1)
  })
})
