import { describe, expect, it } from 'vitest'
import { formatVnd } from '@/lib/domain/money'
import { normalizePhoneVN } from '@/lib/domain/phone'
import { stripVietnamese, slugifyVi } from '@/lib/domain/text'
import { buyLabel, getStockStatus, STOCK_LABEL } from '@/lib/domain/stock'
import { generateOrderCode } from '@/lib/domain/orderCode'
import { canTransition, nextStatus, stockEffect } from '@/lib/domain/orderStatus'
import { computeTotals } from '@/lib/domain/totals'

describe('money', () => {
  it('formats VND', () => {
    expect(formatVnd(12490000)).toBe('12.490.000₫')
    expect(formatVnd(0)).toBe('0₫')
    expect(formatVnd(-5000)).toBe('-5.000₫')
    expect(formatVnd(1000.6)).toBe('1.001₫')
  })
})

describe('phone', () => {
  it('normalizes valid numbers', () => {
    for (const s of ['+84 905 123 456', '84905123456', '0905.123.456', '0905 123 456'])
      expect(normalizePhoneVN(s)).toBe('0905123456')
  })
  it('rejects invalid numbers', () => {
    for (const s of ['12345', '0905', 'abc', '+1 415 555 0100', '00905123456'])
      expect(normalizePhoneVN(s)).toBeNull()
  })
})

describe('text', () => {
  it('strips Vietnamese', () => {
    expect(stripVietnamese('Chuột  Logitech ĐEN')).toBe('chuot logitech den')
  })
  it('slugifies', () => {
    expect(slugifyVi('Laptop ASUS Vivobook 15 OLED (2024)')).toBe('laptop-asus-vivobook-15-oled-2024')
  })
})

describe('stock', () => {
  it('status', () => {
    expect(getStockStatus({ stockQty: 2, allowPreorder: false })).toBe('in_stock')
    expect(getStockStatus({ stockQty: 0, allowPreorder: true })).toBe('preorder')
    expect(getStockStatus({ stockQty: -1, allowPreorder: false })).toBe('out_of_stock')
  })
  it('labels: one rule for every buy button and stock line', () => {
    expect(buyLabel('in_stock')).toBe('Thêm vào giỏ')
    expect(buyLabel('preorder')).toBe('Đặt trước')
    expect(buyLabel('out_of_stock')).toBe('Hết hàng')
    expect(STOCK_LABEL).toEqual({ in_stock: 'Còn hàng', preorder: 'Đặt trước', out_of_stock: 'Hết hàng' })
  })
})

describe('orderCode', () => {
  it('uses VN date', () => {
    expect(generateOrderCode(new Date('2026-12-13T20:00:00Z'), () => 0)).toBe('QK261214-AAAA')
  })
})

describe('orderStatus', () => {
  it('transitions', () => {
    expect(canTransition('new', 'confirmed')).toBe(true)
    expect(canTransition('new', 'cancelled')).toBe(true)
    expect(canTransition('confirmed', 'cancelled')).toBe(true)
    expect(canTransition('shipping', 'cancelled')).toBe(true)
    expect(canTransition('completed', 'cancelled')).toBe(false)
    expect(canTransition('cancelled', 'confirmed')).toBe(false)
    expect(canTransition('new', 'shipping')).toBe(false)
  })
  it('nextStatus', () => {
    expect(nextStatus('new')).toBe('confirmed')
    expect(nextStatus('confirmed')).toBe('shipping')
    expect(nextStatus('shipping')).toBe('completed')
    expect(nextStatus('completed')).toBeNull()
    expect(nextStatus('cancelled')).toBeNull()
  })
  it('stockEffect', () => {
    expect(stockEffect('new', 'confirmed')).toBe('deduct')
    expect(stockEffect('new', 'cancelled')).toBe('none')
    expect(stockEffect('confirmed', 'cancelled')).toBe('restore')
    expect(stockEffect('shipping', 'cancelled')).toBe('restore')
    expect(stockEffect('confirmed', 'shipping')).toBe('none')
    expect(stockEffect('completed', 'cancelled')).toBe('none')
  })
})

describe('totals', () => {
  it('sums', () => {
    expect(computeTotals([{ unitPrice: 690000, qty: 1 }, { unitPrice: 150000, qty: 2 }])).toEqual({ subtotal: 990000, total: 990000 })
  })
})
