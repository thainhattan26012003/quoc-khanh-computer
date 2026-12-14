import { describe, expect, it } from 'vitest'

import { cartCount, cartReducer, clampQty, parseCart, serializeCart } from '@/lib/cart'

describe('cart', () => {
  it('clamps qty to 1..99 and tolerates junk', () => {
    expect(clampQty(0)).toBe(1)
    expect(clampQty(-5)).toBe(1)
    expect(clampQty(150)).toBe(99)
    expect(clampQty(2.9)).toBe(2)
    expect(clampQty(Number.NaN)).toBe(1)
  })

  it('parseCart resets malformed storage to empty', () => {
    expect(parseCart(null)).toEqual([])
    expect(parseCart('{not json')).toEqual([])
    expect(parseCart('{"a":1}')).toEqual([])
    expect(parseCart('"x"')).toEqual([])
  })

  it('parseCart drops bad lines, clamps and merges duplicates, accepts numeric ids', () => {
    const raw = JSON.stringify([
      { productId: 'a', qty: 2 },
      { productId: 'a', qty: 3 },
      { productId: 7, qty: 500 },
      { productId: '', qty: 1 },
      { productId: 'b', qty: 'x' },
      null,
      5,
    ])
    expect(parseCart(raw)).toEqual([
      { productId: 'a', qty: 5 },
      { productId: '7', qty: 99 },
    ])
  })

  it('serialize stores only productId and qty', () => {
    const s = serializeCart([{ productId: 'a', qty: 2, name: 'leak' } as never])
    expect(JSON.parse(s)).toEqual([{ productId: 'a', qty: 2 }])
  })

  it('reducer add/setQty/remove/clear', () => {
    let l = cartReducer([], { type: 'add', id: 'a', qty: 1 })
    l = cartReducer(l, { type: 'add', id: 'a', qty: 98 })
    expect(l).toEqual([{ productId: 'a', qty: 99 }])
    l = cartReducer(l, { type: 'add', id: 'a', qty: 5 })
    expect(l[0].qty).toBe(99)
    l = cartReducer(l, { type: 'add', id: 'b', qty: 0 })
    expect(l[1]).toEqual({ productId: 'b', qty: 1 })
    l = cartReducer(l, { type: 'setQty', id: 'b', qty: 4 })
    expect(cartCount(l)).toBe(103)
    l = cartReducer(l, { type: 'remove', id: 'a' })
    expect(l).toEqual([{ productId: 'b', qty: 4 }])
    expect(cartReducer(l, { type: 'clear' })).toEqual([])
  })
})
