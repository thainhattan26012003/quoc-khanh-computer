import { describe, expect, it } from 'vitest'

import { InventoryError } from '@/lib/inventory/errors'
import { occurredAtFor, voucherCode, voucherProblems } from '@/lib/inventory/voucherTypes'

// 10:00 on 19/12/2026, Vietnam time.
const NOW = new Date('2026-12-19T03:00:00Z')

describe('voucherCode', () => {
  it('is the type prefix, yymm of the voucher date and a 4-digit sequence', () => {
    expect(voucherCode('purchase', '2026-12-05', 1)).toBe('NM-2612-0001')
  })
  it('takes the month of the Vietnam day, not of the UTC instant', () => {
    // 00:30 on 01/01/2027 in Vietnam is still 31/12/2026 in UTC.
    expect(voucherCode('stocktake', '2026-12-31T17:30:00.000Z', 42)).toBe('KK-2701-0042')
  })
})

describe('occurredAtFor', () => {
  it('a backdated in-voucher lands at 00:00 Vietnam time of its day', () => {
    expect(occurredAtFor('purchase', '2026-12-17', NOW)).toBe('2026-12-16T17:00:00.000Z')
  })
  it('a backdated out-voucher lands at 23:59:59.999 Vietnam time of its day', () => {
    expect(occurredAtFor('write_off', '2026-12-17', NOW)).toBe('2026-12-17T16:59:59.999Z')
  })
  it('a backdated stocktake counts at the end of its day', () => {
    expect(occurredAtFor('stocktake', '2026-12-17', NOW)).toBe('2026-12-17T16:59:59.999Z')
  })
  it('a backdated opening balance and customer return come in at the start of their day (spec: DK, NM, KT)', () => {
    expect(occurredAtFor('opening', '2026-12-17', NOW)).toBe('2026-12-16T17:00:00.000Z')
    expect(occurredAtFor('customer_return', '2026-12-17', NOW)).toBe('2026-12-16T17:00:00.000Z')
    expect(occurredAtFor('purchase_return', '2026-12-17', NOW)).toBe('2026-12-17T16:59:59.999Z')
  })
  it('a voucher dated today takes the posting time', () => {
    expect(occurredAtFor('purchase', '2026-12-19', NOW)).toBe(NOW.toISOString())
    expect(occurredAtFor('write_off', '2026-12-19', NOW)).toBe(NOW.toISOString())
  })
  it('refuses a voucher date after today', () => {
    expect(() => occurredAtFor('purchase', '2026-12-20', NOW)).toThrow(new InventoryError(400, 'Ngày chứng từ không được sau hôm nay'))
    expect(() => occurredAtFor('purchase', '2026-12-20', NOW)).toThrow(InventoryError)
  })
})

describe('voucherProblems', () => {
  const line = (product: number, qty: number | null, unitCost?: number | null) => ({ product, qty, unitCost })

  it('a complete voucher of each type has no problem', () => {
    expect(voucherProblems({ type: 'opening', lines: [line(1, 3, 1000)] })).toEqual([])
    expect(voucherProblems({ type: 'purchase', supplier: 7, lines: [line(1, 3, 1000)] })).toEqual([])
    expect(voucherProblems({ type: 'purchase_return', supplier: 7, lines: [line(1, 3, 0)] })).toEqual([])
    expect(voucherProblems({ type: 'customer_return', order: 9, lines: [line(1, 1)] })).toEqual([])
    expect(voucherProblems({ type: 'write_off', reason: 'Vỡ màn hình', lines: [line(1, 1)] })).toEqual([])
    expect(voucherProblems({ type: 'stocktake', lines: [line(1, 4)] })).toEqual([])
  })
  it('a voucher with no line', () => {
    expect(voucherProblems({ type: 'stocktake', lines: [] })).toEqual(['Phiếu chưa có dòng nào'])
  })
  it('a quantity that is zero, negative, fractional or empty', () => {
    expect(voucherProblems({ type: 'write_off', reason: 'x', lines: [line(1, 0), line(2, -1), line(3, 1.5), line(4, null)] })).toEqual([
      'Dòng 1: số lượng phải là số nguyên lớn hơn 0',
      'Dòng 2: số lượng phải là số nguyên lớn hơn 0',
      'Dòng 3: số lượng phải là số nguyên lớn hơn 0',
      'Dòng 4: số lượng phải là số nguyên lớn hơn 0',
    ])
  })
  it('opening and stocktake accept a count of 0 but not a negative or fractional one', () => {
    expect(voucherProblems({ type: 'stocktake', lines: [line(1, 0)] })).toEqual([])
    expect(voucherProblems({ type: 'opening', lines: [line(1, 0, 0)] })).toEqual([])
    expect(voucherProblems({ type: 'stocktake', lines: [line(1, -1), line(2, 0.5)] })).toEqual([
      'Dòng 1: số lượng phải là số nguyên, không âm',
      'Dòng 2: số lượng phải là số nguyên, không âm',
    ])
  })
  it('a priced voucher (DK, NM, TL) line without a unit cost', () => {
    expect(voucherProblems({ type: 'opening', lines: [line(1, 1, null), line(2, 1)] })).toEqual(['Dòng 1: thiếu đơn giá', 'Dòng 2: thiếu đơn giá'])
    expect(voucherProblems({ type: 'purchase', supplier: 7, lines: [line(1, 1, null)] })).toEqual(['Dòng 1: thiếu đơn giá'])
    expect(voucherProblems({ type: 'purchase_return', supplier: 7, lines: [line(1, 1)] })).toEqual(['Dòng 1: thiếu đơn giá'])
  })
  it('a priced voucher line with a negative unit cost', () => {
    expect(voucherProblems({ type: 'purchase', supplier: 7, lines: [line(1, 1, -5)] })).toEqual(['Dòng 1: đơn giá không được âm'])
  })
  it('a purchase or a purchase return without a supplier', () => {
    expect(voucherProblems({ type: 'purchase', lines: [line(1, 1, 10)] })).toEqual(['Thiếu nhà cung cấp'])
    expect(voucherProblems({ type: 'purchase_return', supplier: null, lines: [line(1, 1, 10)] })).toEqual(['Thiếu nhà cung cấp'])
  })
  it('a customer return without its order', () => {
    expect(voucherProblems({ type: 'customer_return', order: null, lines: [line(1, 1)] })).toEqual(['Thiếu đơn hàng gốc'])
  })
  it('a write-off without a reason', () => {
    expect(voucherProblems({ type: 'write_off', lines: [line(1, 1)] })).toEqual(['Thiếu lý do xuất hủy'])
    expect(voucherProblems({ type: 'write_off', reason: '   ', lines: [line(1, 1)] })).toEqual(['Thiếu lý do xuất hủy'])
  })
  it('the same product on two lines', () => {
    expect(voucherProblems({ type: 'stocktake', lines: [line(5, 1), line(6, 1), line(5, 2)] })).toEqual(['Sản phẩm lặp ở dòng 1, 3'])
  })
})
