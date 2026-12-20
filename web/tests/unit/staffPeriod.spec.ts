import { describe, expect, it } from 'vitest'

import { isRealDay, resolveRange } from '@/lib/staff/period'

// 03:00 UTC = 10:00 giờ Việt Nam ngày 20/12/2026.
const now = new Date('2026-12-20T03:00:00Z')

describe('resolveRange', () => {
  it('tháng này: từ mùng 1 tới hôm nay, kỳ trước là trọn tháng trước', () => {
    expect(resolveRange('month', undefined, undefined, now)).toMatchObject({
      key: 'month',
      from: '2026-12-01',
      to: '2026-12-20',
      prevFrom: '2026-11-01',
      prevTo: '2026-11-30',
      label: 'Tháng này',
    })
  })

  it('tháng trước: trọn tháng, kỳ trước là trọn tháng liền trước (31 ngày)', () => {
    expect(resolveRange('last-month', undefined, undefined, now)).toMatchObject({
      from: '2026-11-01',
      to: '2026-11-30',
      prevFrom: '2026-10-01',
      prevTo: '2026-10-31',
    })
  })

  it('7 ngày: 7 ngày tính cả hôm nay, kỳ trước 7 ngày liền trước', () => {
    expect(resolveRange('7d', undefined, undefined, now)).toMatchObject({
      from: '2026-12-14',
      to: '2026-12-20',
      prevFrom: '2026-12-07',
      prevTo: '2026-12-13',
    })
  })

  it('hôm nay theo giờ Việt Nam: 00:30 ngày 20 (17:30 UTC ngày 19) là ngày 20', () => {
    expect(
      resolveRange('today', undefined, undefined, new Date('2026-12-19T17:30:00Z')),
    ).toMatchObject({
      from: '2026-12-20',
      to: '2026-12-20',
      prevFrom: '2026-12-19',
      prevTo: '2026-12-19',
    })
  })

  it('tùy chọn sai thì về tháng này', () => {
    expect(resolveRange('custom', '2026-12-10', '2026-12-05', now).key).toBe('month') // from > to
    expect(resolveRange('custom', '2025-01-01', '2026-12-01', now).key).toBe('month') // quá 366 ngày
    expect(resolveRange('custom', '2026-12-01', '2026-12-25', now).key).toBe('month') // ngày tương lai
    expect(resolveRange('custom', '2026-02-30', '2026-03-05', now).key).toBe('month') // ngày không có thật
    expect(resolveRange('custom', '20261201', '2026-12-05', now).key).toBe('month') // sai dạng
    expect(resolveRange('custom', ['2026-12-01'], '2026-12-05', now).key).toBe('month') // không phải chuỗi
  })

  it('tùy chọn có năm trước 1900 thì về tháng này (Postgres không nhận năm 0000)', () => {
    expect(resolveRange('custom', '0000-01-01', '0000-01-02', now)).toMatchObject({ key: 'month', fellBack: true })
    expect(resolveRange('custom', '1899-12-31', '1900-01-01', now)).toMatchObject({ key: 'month', fellBack: true })
    expect(resolveRange('custom', '1900-01-01', '1900-01-05', now)).toMatchObject({ key: 'custom', fellBack: false })
  })

  it('tùy chọn hợp lệ: giữ ngày, kỳ trước cùng số ngày ngay trước', () => {
    expect(resolveRange('custom', '2026-12-01', '2026-12-10', now)).toMatchObject({
      key: 'custom',
      from: '2026-12-01',
      to: '2026-12-10',
      prevFrom: '2026-11-21',
      prevTo: '2026-11-30',
    })
    // Đúng 366 ngày (tính cả hai đầu) vẫn được.
    expect(resolveRange('custom', '2025-12-20', '2026-12-20', now)).toMatchObject({
      key: 'custom',
      from: '2025-12-20',
      to: '2026-12-20',
    })
    expect(resolveRange('custom', '2025-12-19', '2026-12-20', now).key).toBe('month')
  })

  it('khóa lạ về tháng này', () => {
    expect(resolveRange('không-có', undefined, undefined, now).key).toBe('month')
    expect(resolveRange(undefined, undefined, undefined, now).key).toBe('month')
  })

  it('quý này và năm nay: từ đầu quý / đầu năm tới hôm nay, kỳ trước cùng số ngày', () => {
    expect(resolveRange('quarter', undefined, undefined, now)).toMatchObject({
      from: '2026-10-01',
      to: '2026-12-20',
      prevFrom: '2026-07-12',
      prevTo: '2026-09-30',
    })
    expect(resolveRange('year', undefined, undefined, now)).toMatchObject({
      from: '2026-01-01',
      to: '2026-12-20',
      prevFrom: '2025-01-12',
      prevTo: '2025-12-31',
    })
  })

  it('tháng này khi tháng trước ngắn hơn: 31/3 → kỳ trước là trọn tháng 2', () => {
    expect(
      resolveRange('month', undefined, undefined, new Date('2026-03-31T10:00:00Z')),
    ).toMatchObject({
      from: '2026-03-01',
      to: '2026-03-31',
      prevFrom: '2026-02-01',
      prevTo: '2026-02-28',
    })
  })

  it('tháng trước qua năm: tháng 1 → tháng 12 năm trước, kỳ trước tháng 11', () => {
    expect(
      resolveRange('last-month', undefined, undefined, new Date('2027-01-05T03:00:00Z')),
    ).toMatchObject({
      from: '2026-12-01',
      to: '2026-12-31',
      prevFrom: '2026-11-01',
      prevTo: '2026-11-30',
    })
  })

  it('nửa đêm giờ Việt Nam ngày 1: đã sang tháng mới', () => {
    // 17:00 UTC 30/11 = 00:00 VN 01/12.
    expect(
      resolveRange('month', undefined, undefined, new Date('2026-11-30T17:00:00Z')),
    ).toMatchObject({
      from: '2026-12-01',
      to: '2026-12-01',
      prevFrom: '2026-11-01',
      prevTo: '2026-11-30',
    })
    // Một giây trước đó vẫn là tháng 11.
    expect(
      resolveRange('month', undefined, undefined, new Date('2026-11-30T16:59:59Z')),
    ).toMatchObject({ from: '2026-11-01', to: '2026-11-30' })
  })
  it('fellBack: true khi tham số bị bỏ (để màn hình hiện Notice warn), false khi hợp lệ hoặc không có', () => {
    expect(resolveRange('custom', '2026-12-10', '2026-12-05', now).fellBack).toBe(true)
    expect(resolveRange('custom', '2026-12-01', '2026-12-25', now).fellBack).toBe(true)
    expect(resolveRange('custom', undefined, undefined, now).fellBack).toBe(true)
    expect(resolveRange('không-có', undefined, undefined, now).fellBack).toBe(true)
    expect(resolveRange(['month'], undefined, undefined, now).fellBack).toBe(true)
    expect(resolveRange(undefined, undefined, undefined, now).fellBack).toBe(false)
    expect(resolveRange('', undefined, undefined, now).fellBack).toBe(false)
    expect(resolveRange('month', undefined, undefined, now).fellBack).toBe(false)
    for (const k of ['today', '7d', 'last-month', 'quarter', 'year'])
      expect(resolveRange(k, undefined, undefined, now).fellBack, k).toBe(false)
    expect(resolveRange('custom', '2026-12-01', '2026-12-10', now).fellBack).toBe(false)
  })
})

describe('isRealDay', () => {
  it('chỉ nhận ngày có thật dạng YYYY-MM-DD, năm 1900–9999', () => {
    for (const d of ['1900-01-01', '2026-02-28', '2028-02-29', '9999-12-31']) expect(isRealDay(d), d).toBe(true)
    for (const d of ['0000-01-01', '1899-12-31', '2026-02-29', '2026-13-01', '2026-1-01', '20261201', '', ' 2026-12-01'])
      expect(isRealDay(d), d).toBe(false)
    expect(isRealDay(undefined)).toBe(false)
    expect(isRealDay(['2026-12-01'])).toBe(false)
  })
})
