import { describe, expect, it } from 'vitest'

import { normalizeQuickLines, priceQuickLines, type QuickProduct } from '@/lib/admin/quickOrder'

const products = new Map<string, QuickProduct>([
  ['1', { id: 1, name: 'Chuột', price: 150000, contactForPrice: false }],
  ['2', { id: 2, name: 'Card rời', price: null, contactForPrice: true }],
  ['3', { id: 3, name: 'Có giá nhưng báo giá', price: 500000, contactForPrice: true }],
])
const price = (lines: { productId: string; qty: number; unitPrice?: number }[]) => {
  const n = normalizeQuickLines(lines)
  if (!n.ok) return n
  return priceQuickLines(n.lines, products)
}

describe('quick order pricing', () => {
  it('uses the DB price for normally priced products', () => {
    expect(price([{ productId: '1', qty: 2 }])).toEqual({ ok: true, lines: [{ product: 1, nameSnapshot: 'Chuột', unitPrice: 150000, qty: 2 }] })
  })

  it('rejects a client price on a normally priced product', () => {
    const r = price([{ productId: '1', qty: 1, unitPrice: 1 }])
    expect(r.ok).toBe(false)
  })

  it('accepts a client price for contact-for-price products (including price 0)', () => {
    expect(price([{ productId: '2', qty: 1, unitPrice: 12000000 }])).toMatchObject({ ok: true, lines: [{ unitPrice: 12000000 }] })
    expect(price([{ productId: '3', qty: 1, unitPrice: 0 }])).toMatchObject({ ok: true, lines: [{ unitPrice: 0 }] })
  })

  it('requires a client price for contact-for-price products', () => {
    expect(price([{ productId: '2', qty: 1 }]).ok).toBe(false)
  })

  it('validates the client price range and integer-ness', () => {
    for (const unitPrice of [-1, 1.5, 1_000_000_001, Number.NaN]) {
      expect(price([{ productId: '2', qty: 1, unitPrice }]).ok).toBe(false)
    }
    expect(price([{ productId: '2', qty: 1, unitPrice: 1_000_000_000 }]).ok).toBe(true)
  })

  it('merges duplicates and validates qty/ids', () => {
    expect(price([{ productId: '1', qty: 60 }, { productId: '1', qty: 60 }])).toMatchObject({ lines: [{ qty: 99 }] })
    expect(price([{ productId: 'x', qty: 1 }]).ok).toBe(false)
    // Id dài hơn 9 chữ số làm truy vấn Postgres lỗi (integer): từ chối trước khi đọc DB.
    expect(normalizeQuickLines([{ productId: '1234567890', qty: 1 }]).ok).toBe(false)
    expect(normalizeQuickLines([{ productId: '123456789', qty: 1 }]).ok).toBe(true)
    expect(price([{ productId: '1', qty: 0 }]).ok).toBe(false)
    expect(price([]).ok).toBe(false)
  })
})
