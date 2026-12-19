import { describe, expect, it } from 'vitest'

import { printMeta } from '@/lib/inventory/printData'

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
