import { describe, expect, it } from 'vitest'

import { exVat, vatRateOn, type VatRow } from '@/lib/inventory/vat'
import { vnDay } from '@/lib/inventory/voucherTypes'

// The table the kho_gia_von migration seeds (NĐ 174/2025).
const TABLE: VatRow[] = [
  { from: '2025-07-01', rate: 8 },
  { from: '2027-01-01', rate: 10 },
]

describe('vatRateOn', () => {
  it('23:59:59 VN on 31/12/2026 is still in the 8% period', () => {
    expect(vatRateOn(TABLE, new Date('2026-12-31T16:59:59Z'))).toBe(8)
  })
  it('00:00 VN on 01/01/2027 moves to 10%', () => {
    expect(vatRateOn(TABLE, new Date('2026-12-31T17:00:00Z'))).toBe(10)
  })
  it('a day before the first row falls back to 10', () => {
    expect(vatRateOn(TABLE, new Date('2025-06-30T12:00:00Z'))).toBe(10)
  })
  it('an empty table means 10', () => {
    expect(vatRateOn([], new Date('2026-12-19T03:00:00Z'))).toBe(10)
  })
  it('reads rows in any order and rows stored as ISO timestamps', () => {
    const stored = [
      { from: '2027-01-01T00:00:00.000Z', rate: 10 },
      { from: '2025-06-30T17:00:00.000Z', rate: 8 }, // 00:00 VN on 01/07/2025
    ]
    expect(vatRateOn(stored, new Date('2025-06-30T17:00:00Z'))).toBe(8)
    expect(vatRateOn(stored, new Date('2025-06-30T16:59:59Z'))).toBe(10)
  })
})

describe('vnDay', () => {
  it('gives the Vietnam calendar day of an instant', () => {
    expect(vnDay(new Date('2026-12-31T16:59:59Z'))).toBe('2026-12-31')
    expect(vnDay('2026-12-31T17:00:00.000Z')).toBe('2027-01-01')
  })
  it('keeps a bare YYYY-MM-DD as that day', () => {
    expect(vnDay('2025-07-01')).toBe('2025-07-01')
  })
})

describe('exVat', () => {
  it('takes the VAT out of a gross price, rounded to whole dong', () => {
    expect(exVat(11_000_000, 10)).toBe(10_000_000)
    expect(exVat(999, 10)).toBe(908)
    expect(exVat(1_000_000, 8)).toBe(925_926)
    expect(exVat(500_000, 0)).toBe(500_000)
  })
})
