import { describe, expect, it } from 'vitest'

import { resolveRange } from '@/lib/staff/period'

// Ngày và tháng theo giờ Việt Nam (UTC+7). Trước T16 kiểm vnBoundaries của Tổng quan cũ (lib/admin/dashboard.ts, đã
// xóa); Tổng quan mới lấy kỳ từ resolveRange.
const day = (at: string) => resolveRange('today', undefined, undefined, new Date(at)).from
const monthFrom = (at: string) => resolveRange('month', undefined, undefined, new Date(at)).from

describe('ngày và tháng giờ Việt Nam (resolveRange)', () => {
  it('23:30 VN ngày 31/12 vẫn là 31/12, tháng 12', () => {
    expect(day('2026-12-31T16:30:00Z')).toBe('2026-12-31')
    expect(monthFrom('2026-12-31T16:30:00Z')).toBe('2026-12-01')
  })
  it('00:00 VN ngày 1/1 sang ngày và tháng mới', () => {
    expect(day('2026-12-31T17:00:00Z')).toBe('2027-01-01')
    expect(monthFrom('2026-12-31T17:00:00Z')).toBe('2027-01-01')
  })
  it('một giây trước 1/12 giờ VN vẫn là tháng 11', () => {
    expect(day('2026-11-30T16:59:59Z')).toBe('2026-11-30')
    expect(monthFrom('2026-11-30T16:59:59Z')).toBe('2026-11-01')
  })
  it('2026-12-01T16:59:59Z là 23:59:59 VN ngày 1/12', () => {
    expect(day('2026-12-01T16:59:59Z')).toBe('2026-12-01')
    expect(monthFrom('2026-12-01T16:59:59Z')).toBe('2026-12-01')
  })
})
