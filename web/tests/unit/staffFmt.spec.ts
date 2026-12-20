import { describe, expect, it } from 'vitest'

import { dmy, dmyHm, money, pct, qty, signedMoney, signedQty } from '@/components/staff/ui/fmt'
import { formatVnd } from '@/lib/domain/money'

describe('fmt: định dạng số của quản trị', () => {
  it('số lượng có dấu chấm ngăn nghìn, số âm dùng dấu trừ −', () => {
    expect(qty(1234567)).toBe('1.234.567')
    expect(qty(-3)).toBe('−3')
    expect(qty(0)).toBe('0')
  })

  it('cột "đổi": số dương có +, số âm có −, số 0 không dấu', () => {
    expect(signedQty(10)).toBe('+10')
    expect(signedQty(-3)).toBe('−3')
    expect(signedQty(0)).toBe('0')
    expect(signedQty(1200)).toBe('+1.200')
  })

  it('tiền dùng formatVnd, số âm đổi gạch nối thành dấu trừ −', () => {
    expect(money(12400000)).toBe(formatVnd(12400000))
    expect(money(-6200000)).toBe(`−${formatVnd(6200000)}`)
    expect(money(-0.4)).toBe(formatVnd(0))
  })

  it('tiền có dấu ở cột "giá trị đổi"', () => {
    expect(signedMoney(-6200000).startsWith('−')).toBe(true)
    expect(signedMoney(-6200000)).toBe(`−${formatVnd(6200000)}`)
    expect(signedMoney(6200000)).toBe(`+${formatVnd(6200000)}`)
    expect(signedMoney(0)).toBe(formatVnd(0))
  })

  it('phần trăm một chữ số thập phân, dấu phẩy kiểu Việt; không có số thì gạch', () => {
    expect(pct(0.1904)).toBe('19,0%')
    expect(pct(-0.04)).toBe('−4,0%')
    expect(pct(null)).toBe('–')
  })

  it('ngày dd/mm/yyyy, giờ theo giờ Việt Nam', () => {
    expect(dmy('2026-12-20')).toBe('20/12/2026')
    expect(dmy('2026-12-20T09:14:00.000Z')).toBe('20/12/2026')
    // 17:30 UTC ngày 19 là 00:30 ngày 20 ở Việt Nam.
    expect(dmyHm('2026-12-19T17:30:00.000Z')).toBe('20/12/2026 00:30')
    expect(dmyHm('không phải ngày')).toBe('không phải ngày')
  })
})
