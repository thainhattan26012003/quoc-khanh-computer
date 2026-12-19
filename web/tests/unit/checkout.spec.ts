import { describe, expect, it } from 'vitest'

import {
  buildLineViews,
  cartSignature,
  cartTotals,
  describeNotices,
  diffDisplayed,
  LOOKUP_BUSY_MESSAGE,
  mapLookupResponse,
  parseLastOrder,
  priceNotice,
  showVietQr,
  mapCheckoutResponse,
  PHONE_ERROR,
  RATE_LIMIT_MESSAGE,
  resolveKey,
  toSeenPrices,
  validateName,
  validatePhone,
  type CartItemData,
} from '@/lib/checkout'
import { shouldDismissSwipe } from '@/lib/swipe'

const item = (id: string, price: number | null, over: Partial<CartItemData> = {}): CartItemData => ({
  id,
  name: `SP ${id}`,
  slug: `sp-${id}`,
  image: null,
  price,
  stockStatus: 'in_stock',
  ...over,
})

describe('cart totals', () => {
  const items = new Map([
    ['1', item('1', 100_000)],
    ['2', item('2', null)],
  ])

  it('contact-for-price lines count 0 and set the flag; missing products are excluded', () => {
    const views = buildLineViews(
      [
        { productId: '1', qty: 2 },
        { productId: '2', qty: 1 },
        { productId: '3', qty: 5 },
      ],
      items,
    )
    expect(views.map((v) => v.available)).toEqual([true, true, false])
    const t = cartTotals(views)
    expect(t).toMatchObject({ subtotal: 200_000, hasContactForPrice: true, availableCount: 2 })
    expect(views[1]).toMatchObject({ contactForPrice: true, lineTotal: 0 })
  })

  it('blocked ids (rejected by the server) are treated as unavailable', () => {
    const views = buildLineViews([{ productId: '1', qty: 1 }], items, new Set(['1']))
    expect(views[0].available).toBe(false)
    expect(cartTotals(views).subtotal).toBe(0)
  })
})

describe('price notices', () => {
  it('reports price changes against the last seen snapshot and lists unavailable lines', () => {
    const seen = toSeenPrices(
      buildLineViews(
        [
          { productId: '1', qty: 1 },
          { productId: '2', qty: 1 },
        ],
        new Map([
          ['1', item('1', 100_000)],
          ['2', item('2', 50_000)],
        ]),
      ),
    )
    const now = buildLineViews(
      [
        { productId: '1', qty: 1 },
        { productId: '2', qty: 1 },
        { productId: '9', qty: 1 },
      ],
      new Map([['1', item('1', 120_000)]]),
    )
    const n = describeNotices(seen, now)
    expect(n.changed).toEqual([{ productId: '1', name: 'SP 1', from: 100_000, to: 120_000 }])
    expect(n.unavailable.map((u) => u.productId)).toEqual(['2', '9'])
    expect(n.unavailable[0].name).toBe('SP 2')
    expect(n.unavailable[1].name).toBeNull()
  })

  it('no snapshot means no price-change notice', () => {
    const now = buildLineViews([{ productId: '1', qty: 1 }], new Map([['1', item('1', 1)]]))
    expect(describeNotices({}, now).changed).toEqual([])
  })
})

describe('checkout response mapping', () => {
  it('201 is ok', () => {
    expect(mapCheckoutResponse(201, { code: 'QK1', total: 5, payment: 'cod' })).toEqual({ kind: 'ok', code: 'QK1', total: 5, payment: 'cod', vietqrUrl: undefined })
  })
  it('400 fieldErrors map onto fields; the phone message is the client one; unknown keys become a form error', () => {
    const o = mapCheckoutResponse(400, { fieldErrors: { phone: 'Số điện thoại không hợp lệ', customerName: 'Vui lòng nhập họ tên', lines: 'Giỏ hàng trống' } })
    expect(o).toEqual({
      kind: 'invalid',
      fieldErrors: { phone: PHONE_ERROR, customerName: 'Vui lòng nhập họ tên' },
      formError: 'Giỏ hàng trống',
    })
  })
  it('400 lineErrors', () => {
    const lineErrors = [{ productId: '1', reason: 'unavailable' }]
    expect(mapCheckoutResponse(400, { lineErrors })).toEqual({ kind: 'lines', lineErrors })
  })
  it('429, 500 and network failures', () => {
    expect(mapCheckoutResponse(429, { error: 'rate_limited' })).toEqual({ kind: 'rate_limited', message: RATE_LIMIT_MESSAGE })
    expect(mapCheckoutResponse(500, { error: 'internal' }).kind).toBe('retry')
    expect(mapCheckoutResponse(0, null).kind).toBe('retry')
    expect(mapCheckoutResponse(201, { nonsense: true }).kind).toBe('retry')
  })
})

describe('idempotency key policy', () => {
  it('reuses the key while the cart is unchanged and mints a new one when it changes', () => {
    let n = 0
    const gen = () => `k${++n}`
    const sig = cartSignature([
      { productId: '2', qty: 1 },
      { productId: '1', qty: 3 },
    ])
    expect(sig).toBe(cartSignature([{ productId: '1', qty: 3 }, { productId: '2', qty: 1 }]))
    const first = resolveKey(null, sig, gen)
    expect(resolveKey(first, sig, gen)).toBe(first) // retry after network error
    const changed = resolveKey(first, cartSignature([{ productId: '1', qty: 4 }]), gen)
    expect(changed.key).toBe('k2')
    expect(resolveKey(null, sig, gen).key).toBe('k3') // fresh key after a 201 (state cleared)
  })
})

describe('validation', () => {
  it('name and phone', () => {
    expect(validateName('  ')).toBe('Vui lòng nhập họ tên')
    expect(validateName('A')).toBeNull()
    expect(validatePhone('12345')).toBe(PHONE_ERROR)
    expect(validatePhone('')).toBe('Vui lòng nhập số điện thoại')
    expect(validatePhone('0905 123 456')).toBeNull()
  })
})

describe('swipe dismiss', () => {
  it('dismisses on velocity > 0.11 px/ms or distance > 30% of the height', () => {
    expect(shouldDismissSwipe({ dy: 40, dt: 300, height: 500 })).toBe(true) // 0.133 px/ms
    expect(shouldDismissSwipe({ dy: 30, dt: 300, height: 500 })).toBe(false) // 0.1 px/ms, 6%
    expect(shouldDismissSwipe({ dy: 160, dt: 5000, height: 500 })).toBe(true) // slow but 32%
    expect(shouldDismissSwipe({ dy: 140, dt: 5000, height: 500 })).toBe(false)
    expect(shouldDismissSwipe({ dy: -200, dt: 50, height: 500 })).toBe(false) // upward never dismisses
  })
})

describe('pre-submit diff against fresh data', () => {
  const lines = [
    { productId: '1', qty: 1 },
    { productId: '2', qty: 1 },
    { productId: '3', qty: 1 },
  ]
  const shown = buildLineViews(lines, new Map([['1', item('1', 100)], ['2', item('2', 50)]]), new Set())

  it('is empty when nothing moved; lines already unavailable are not re-reported', () => {
    const fresh = new Map([['1', item('1', 100)], ['2', item('2', 50)]])
    const d = diffDisplayed(shown, fresh)
    expect(d.changed).toEqual([])
    expect(d.unavailable).toEqual([])
  })
  it('reports price changes and lines that vanished', () => {
    const d = diffDisplayed(shown, new Map([['1', item('1', 120)]]))
    expect(d.changed).toEqual([{ productId: '1', name: 'SP 1', from: 100, to: 120 }])
    expect(d.unavailable).toEqual([{ productId: '2', name: 'SP 2' }])
  })
})

describe('price notice and last order', () => {
  it('priceNotice only when the charged total differs', () => {
    expect(priceNotice(100, 100)).toBeNull()
    expect(priceNotice(100, 120)).toEqual({ shown: 100, charged: 120 })
  })
  it('parseLastOrder keeps the stashed order and rejects junk', () => {
    const full = { code: 'QK1', phone: '0905123456', customerName: 'A', total: 5, payment: 'bank_transfer', vietqrUrl: 'https://img.vietqr.io/x', lines: [{ name: 'n', qty: 1, unitPrice: 5 }], priceNotice: { shown: 4, charged: 5 } }
    expect(parseLastOrder(JSON.stringify(full))).toEqual(full)
    expect(parseLastOrder(JSON.stringify({ code: 'QK1', phone: '0905123456' }))).toEqual({ code: 'QK1', phone: '0905123456', customerName: '' })
    expect(parseLastOrder('{bad')).toBeNull()
    expect(parseLastOrder(null)).toBeNull()
  })
})

describe('lookup copy', () => {
  it('429 uses the lookup-specific busy message, never the checkout one', () => {
    const o = mapLookupResponse(429, { error: 'rate_limited' })
    expect(o).toEqual({ kind: 'rate_limited', message: LOOKUP_BUSY_MESSAGE })
    expect(LOOKUP_BUSY_MESSAGE).not.toContain('đặt nhiều đơn')
    expect(mapLookupResponse(0, null).kind).toBe('error')
  })
  it('QR is shown while status is unknown, new or confirmed only', () => {
    const base = { payment: 'bank_transfer' as const, vietqrUrl: 'u' }
    expect(showVietQr({ ...base, status: null })).toBe(true)
    expect(showVietQr({ ...base, status: 'confirmed' })).toBe(true)
    expect(showVietQr({ ...base, status: 'shipping' })).toBe(false)
  })
})

describe('cart ids and the pre-submit read', () => {
  it('normalizeIds dedupes, keeps digits only, sorts numerically and caps at 100', async () => {
    const { normalizeIds } = await import('@/lib/domain/ids')
    expect(normalizeIds(['10', '2', '2', 'x', '', '3a', '1'])).toEqual(['1', '2', '10'])
    expect(normalizeIds(Array.from({ length: 150 }, (_, i) => String(i + 1)))).toHaveLength(100)
  })

  it('normalizeIds drops ids longer than 9 digits (they would overflow the integer id column and 500 the query)', async () => {
    const { normalizeIds } = await import('@/lib/domain/ids')
    expect(normalizeIds(['999999999', '1000000000', '99999999999999999999', '7'])).toEqual(['7', '999999999'])
  })

  it('fetchCartItems asks for fresh data (fresh=1), bypassing the cached read', async () => {
    const { fetchCartItems } = await import('@/lib/orderApi')
    const seen: string[] = []
    const real = globalThis.fetch
    globalThis.fetch = (async (url: string) => {
      seen.push(String(url))
      return new Response(JSON.stringify({ items: [] }), { status: 200 })
    }) as typeof fetch
    try {
      await fetchCartItems(['2', '1'])
    } finally {
      globalThis.fetch = real
    }
    expect(seen).toHaveLength(1)
    expect(seen[0]).toContain('/cart-items.json?')
    expect(seen[0]).toContain('fresh=1')
    expect(seen[0]).toContain('ids=2%2C1')
  })
})
