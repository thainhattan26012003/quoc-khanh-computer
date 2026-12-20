import { describe, expect, it } from 'vitest'

import { axisUnit, niceScale, placeTip, tickText } from '@/components/staff/ui/chartScale'
import { formatVnd } from '@/lib/domain/money'

const qtyFormat = (n: number) => String(n)

describe('niceScale: thang trục y', () => {
  it('số tròn, chứa 0, đủ phủ giá trị lớn nhất', () => {
    expect(niceScale(0, 8_400_000)).toEqual({ lo: 0, hi: 10_000_000, ticks: [0, 2_500_000, 5_000_000, 7_500_000, 10_000_000] })
  })

  it('có số âm thì kéo xuống dưới 0 một nấc', () => {
    const s = niceScale(-150_000, 6_100_000)
    expect(s.lo).toBe(-2_000_000)
    expect(s.ticks).toContain(0)
    expect(s.hi).toBeGreaterThanOrEqual(6_100_000)
  })

  it('mọi giá trị bằng 0: chỉ một nấc 0, miền [0, 1]', () => {
    expect(niceScale(0, 0)).toEqual({ lo: 0, hi: 1, ticks: [0] })
  })

  it('số nhỏ: bước không dưới 1 (không có nấc 0,25 cho số lượng)', () => {
    expect(niceScale(0, 1).ticks).toEqual([0, 1])
    expect(niceScale(0, 3).ticks).toEqual([0, 1, 2, 3])
  })
})

describe('axisUnit: đơn vị ghi trên trục', () => {
  it('tiền theo độ lớn', () => {
    expect(axisUnit(8_400_000, formatVnd)).toEqual({ div: 1e6, label: 'triệu ₫' })
    expect(axisUnit(1_284_500_000, formatVnd)).toEqual({ div: 1e9, label: 'tỷ ₫' })
    expect(axisUnit(45_000, formatVnd)).toEqual({ div: 1e3, label: 'nghìn ₫' })
  })

  it('mọi giá trị bằng 0 thì không chia, chỉ ký hiệu', () => {
    expect(axisUnit(0, formatVnd)).toEqual({ div: 1, label: '₫' })
    expect(axisUnit(0, qtyFormat)).toEqual({ div: 1, label: '' })
  })
})

describe('tickText', () => {
  it('dấu phẩy thập phân, chấm ngăn nghìn, dấu trừ −', () => {
    expect(tickText(7_500_000, 1e6)).toBe('7,5')
    expect(tickText(-2_000_000, 1e6)).toBe('−2')
    expect(tickText(1200, 1)).toBe('1.200')
    expect(tickText(0, 1e6)).toBe('0')
  })
})

describe('placeTip: tooltip không bị cắt', () => {
  it('đủ chỗ thì nằm trên đỉnh, căn giữa mốc', () => {
    expect(placeTip({ x: 300, anchor: 150, w: 200, h: 80, width: 640 })).toEqual({ left: 200, top: 60, below: false })
  })

  it('đỉnh gần mép trên thì lật xuống dưới', () => {
    expect(placeTip({ x: 300, anchor: 30, w: 200, h: 80, width: 640 })).toEqual({ left: 200, top: 40, below: true })
  })

  it('không ra ngoài bề ngang khung', () => {
    expect(placeTip({ x: 10, anchor: 150, w: 200, h: 80, width: 640 }).left).toBe(0)
    expect(placeTip({ x: 630, anchor: 150, w: 200, h: 80, width: 640 }).left).toBe(440)
  })
})
