import { describe, expect, it } from 'vitest'

import { stockBadge } from '@/components/staff/cells/StockCell'

// Huy hiệu tồn ở danh sách sản phẩm và khối "Tồn kho" (T13): quy tắc stockStatus của Tồn kho, ngưỡng trống là 3.
describe('stockBadge', () => {
  it('tồn bằng ngưỡng là "Sắp hết", trên ngưỡng là "Còn hàng"', () => {
    expect(stockBadge(5, 5)).toEqual({ key: 'low', tone: 'warn', label: 'Sắp hết' })
    expect(stockBadge(6, 5)).toEqual({ key: 'ok', tone: 'ok', label: 'Còn hàng' })
    expect(stockBadge(1, 5)).toMatchObject({ key: 'low' })
  })

  it('0 là "Hết hàng", âm là "Tồn âm", cả hai màu đỏ', () => {
    expect(stockBadge(0, 3)).toEqual({ key: 'out', tone: 'danger', label: 'Hết hàng' })
    expect(stockBadge(-1, 3)).toEqual({ key: 'negative', tone: 'danger', label: 'Tồn âm' })
  })

  it('ngưỡng trống (null, undefined) tính là 3', () => {
    expect(stockBadge(3, null)).toMatchObject({ key: 'low' })
    expect(stockBadge(4, null)).toMatchObject({ key: 'ok' })
    expect(stockBadge(3, undefined)).toMatchObject({ key: 'low' })
    expect(stockBadge(4, undefined)).toMatchObject({ key: 'ok' })
  })

  it('ngưỡng 0: tồn dương nào cũng "Còn hàng"', () => {
    expect(stockBadge(1, 0)).toMatchObject({ key: 'ok' })
  })
})
