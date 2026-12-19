import { describe, expect, it } from 'vitest'

import { orderSlipLines, printMeta } from '@/lib/inventory/printData'

describe('printMeta', () => {
  it('stock-in vouchers: DK, NM, KT', () => {
    for (const k of ['opening', 'purchase', 'customer_return'] as const) {
      expect(printMeta(k)).toEqual({
        title: 'PHIẾU NHẬP KHO',
        signers: ['Người lập phiếu', 'Người giao hàng', 'Thủ kho', 'Kế toán trưởng'],
        columns: 'value',
      })
    }
  })
  it('stock-out vouchers: TL, XH and the order slip', () => {
    for (const k of ['purchase_return', 'write_off', 'order'] as const) {
      expect(printMeta(k)).toEqual({
        title: 'PHIẾU XUẤT KHO',
        signers: ['Người lập phiếu', 'Người nhận hàng', 'Thủ kho', 'Kế toán trưởng'],
        columns: 'value',
      })
    }
  })
  it('stocktake: count columns, its own signers', () => {
    expect(printMeta('stocktake')).toEqual({
      title: 'BIÊN BẢN KIỂM KÊ',
      signers: ['Người kiểm kê', 'Thủ kho', 'Kế toán trưởng', 'Giám đốc'],
      columns: 'count',
    })
  })
})

describe('orderSlipLines', () => {
  const products = new Map([
    [1, { id: 1, sku: 'A', name: 'Hàng A' }],
    [2, { id: 2, sku: 'B', name: 'Hàng B' }],
  ])
  const pick = (lines: ReturnType<typeof orderSlipLines>) => lines.map((l) => [l.sku, l.qty, l.unitPrice, l.amount])

  it('takes the amount from the ledger: 3 units costing 1.000.000 print 1.000.000', () => {
    const lines = orderSlipLines([{ product: 1, qty: 3, nameSnapshot: 'A in đơn' }], new Map([[1, { qty: 3, value: 1_000_000 }]]), products)
    expect(pick(lines)).toEqual([['A', 3, 333_333, 1_000_000]])
    expect(lines[0].name).toBe('A in đơn')
  })

  it('splits one product over two lines by quantity, the last line taking the rounding', () => {
    const lines = orderSlipLines([{ product: 1, qty: 1 }, { product: 2, qty: 1 }, { product: 1, qty: 2 }], new Map([[1, { qty: 3, value: 1_000_000 }], [2, { qty: 1, value: 50_000 }]]), products)
    expect(pick(lines)).toEqual([
      ['A', 1, 333_333, 333_333],
      ['B', 1, 50_000, 50_000],
      ['A', 2, 333_334, 666_667],
    ])
  })

  it('a line with no sale row (order not confirmed) prints at 0', () => {
    expect(pick(orderSlipLines([{ product: 2, qty: 4 }], new Map(), products))).toEqual([['B', 4, 0, 0]])
  })
})
