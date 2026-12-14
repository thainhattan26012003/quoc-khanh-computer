import { describe, expect, it } from 'vitest'

import { vnBoundaries } from '@/lib/admin/dashboard'

const iso = (d: Date) => d.toISOString()

describe('vnBoundaries (Asia/Ho_Chi_Minh, UTC+7)', () => {
  it('23:30 VN on Dec 31 is still Dec 31 / December', () => {
    const b = vnBoundaries(new Date('2026-12-31T16:30:00Z'))
    expect(iso(b.dayStart)).toBe('2026-12-30T17:00:00.000Z')
    expect(iso(b.monthStart)).toBe('2026-11-30T17:00:00.000Z')
  })
  it('00:00 VN on Jan 1 starts a new day and month', () => {
    const b = vnBoundaries(new Date('2026-12-31T17:00:00Z'))
    expect(iso(b.dayStart)).toBe('2026-12-31T17:00:00.000Z')
    expect(iso(b.monthStart)).toBe('2026-12-31T17:00:00.000Z')
  })
  it('one second before VN Dec 1 is still November', () => {
    const b = vnBoundaries(new Date('2026-11-30T16:59:59Z'))
    expect(iso(b.dayStart)).toBe('2026-11-29T17:00:00.000Z')
    expect(iso(b.monthStart)).toBe('2026-10-31T17:00:00.000Z')
  })
  it('2026-12-01T16:59:59Z is 23:59:59 VN on Dec 1', () => {
    const b = vnBoundaries(new Date('2026-12-01T16:59:59Z'))
    expect(iso(b.dayStart)).toBe('2026-11-30T17:00:00.000Z')
    expect(iso(b.monthStart)).toBe('2026-11-30T17:00:00.000Z')
  })
})
