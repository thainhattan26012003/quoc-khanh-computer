import { describe, expect, it } from 'vitest'

import { MOVEMENT_LABEL } from '@/lib/inventory/reports'
import { cleanText, LEDGER_REASONS, ledgerRange, parseLedgerExport, parseLedgerFilters } from '@/lib/staff/ledgerList'

// 21/12/2026 10:00 giờ Việt Nam.
const NOW = new Date('2026-12-21T03:00:00.000Z')

describe('parseLedgerFilters', () => {
  it('không có tham số: không lọc, ẩn dòng đã hủy, trang 1', () => {
    expect(parseLedgerFilters({})).toEqual({ showCancelled: false, page: 1 })
  })

  it('giữ sản phẩm, lý do, chứng từ, dòng đã hủy và trang hợp lệ', () => {
    expect(parseLedgerFilters({ product: '12', reason: 'purchase', code: ' NM-2612-0007 ', cancelled: '1', page: '3' })).toEqual({
      productId: 12,
      reason: 'purchase',
      code: 'NM-2612-0007',
      showCancelled: true,
      page: 3,
    })
  })

  it('giá trị lạ bị bỏ: id sai dạng, lý do không có, trang âm, mảng lấy phần tử đầu', () => {
    expect(parseLedgerFilters({ product: '12abc', reason: 'steal', page: '-2', cancelled: 'yes' })).toEqual({ showCancelled: false, page: 1 })
    expect(parseLedgerFilters({ product: '1234567890' })).toEqual({ showCancelled: false, page: 1 })
    expect(parseLedgerFilters({ product: ['7', '8'], reason: ['sale'] })).toMatchObject({ productId: 7, reason: 'sale' })
  })

  it('chứng từ: bỏ ký tự điều khiển (NUL làm Postgres lỗi), cắt 60 ký tự, chuỗi rỗng là không lọc', () => {
    expect(parseLedgerFilters({ code: 'NM\u0000-26\u001f12\u007f' }).code).toBe('NM-2612')
    expect(parseLedgerFilters({ code: '%00\u0000' }).code).toBe('%00')
    expect(parseLedgerFilters({ code: '\u0000 \u0001' }).code).toBeUndefined()
    expect(parseLedgerFilters({ code: 'x'.repeat(80) }).code).toHaveLength(60)
  })
})

describe('cleanText', () => {
  it('bỏ ký tự điều khiển, cắt khoảng trắng hai đầu; không phải chuỗi thì rỗng', () => {
    expect(cleanText('\u0000 a\tb \u007f')).toBe('ab')
    expect(cleanText(undefined)).toBe('')
    expect(cleanText(42)).toBe('')
  })
})

describe('ledgerRange', () => {
  it('mặc định tháng này, không cảnh báo', () => {
    expect(ledgerRange({}, NOW)).toMatchObject({ key: 'month', from: '2026-12-01', to: '2026-12-21', fellBack: false })
  })

  it('kỳ tùy chọn hợp lệ được giữ', () => {
    expect(ledgerRange({ range: 'custom', from: '2026-11-05', to: '2026-12-02' }, NOW)).toMatchObject({ key: 'custom', from: '2026-11-05', to: '2026-12-02', fellBack: false })
  })

  it('năm dưới 1900 (năm 0000 qua được Date nhưng Postgres từ chối) rơi về tháng này kèm cảnh báo', () => {
    expect(ledgerRange({ range: 'custom', from: '0000-01-01', to: '0000-01-01' }, NOW)).toMatchObject({ key: 'month', from: '2026-12-01', fellBack: true })
    expect(ledgerRange({ range: 'custom', from: '1899-12-31', to: '1899-12-31' }, NOW)).toMatchObject({ key: 'month', fellBack: true })
  })

  it('kỳ sai (từ sau đến, tương lai) rơi về tháng này kèm cảnh báo', () => {
    expect(ledgerRange({ range: 'custom', from: '2026-12-10', to: '2026-12-01' }, NOW)).toMatchObject({ key: 'month', fellBack: true })
    expect(ledgerRange({ range: 'custom', from: '2026-12-10', to: '2027-01-01' }, NOW)).toMatchObject({ key: 'month', fellBack: true })
  })
})

describe('parseLedgerExport', () => {
  it('đủ tham số: một truy vấn không phân trang', () => {
    expect(parseLedgerExport({ from: '2026-12-01', to: '2026-12-20', product: '5', reason: 'sale', code: 'QK', cancelled: '1', page: '4' }, NOW, 20_000)).toEqual({
      from: '2026-12-01',
      to: '2026-12-20',
      productId: 5,
      reason: 'sale',
      code: 'QK',
      showCancelled: true,
      page: 1,
      pageSize: 20_000,
    })
  })

  it('không có ngày: tháng này đến hôm nay', () => {
    expect(parseLedgerExport({}, NOW, 10)).toMatchObject({ from: '2026-12-01', to: '2026-12-21', showCancelled: false })
  })

  it('ngày sai dạng, năm 0000, năm trên 9999, từ sau đến: lỗi', () => {
    expect(parseLedgerExport({ from: '2026-13-01' }, NOW, 10)).toHaveProperty('error')
    expect(parseLedgerExport({ from: '0000-01-01', to: '0000-01-02' }, NOW, 10)).toHaveProperty('error')
    expect(parseLedgerExport({ from: '2026-12-01', to: '10000-01-01' }, NOW, 10)).toHaveProperty('error')
    expect(parseLedgerExport({ from: '2026-12-10', to: '2026-12-01' }, NOW, 10)).toHaveProperty('error')
  })

  it('id sản phẩm sai dạng: lỗi (400), không lặng lẽ bỏ lọc', () => {
    expect(parseLedgerExport({ product: 'abc' }, NOW, 10)).toHaveProperty('error')
  })
})

describe('LEDGER_REASONS', () => {
  it('mọi lý do của sổ kho, nhãn đúng bằng MOVEMENT_LABEL của báo cáo', () => {
    expect(Object.keys(LEDGER_REASONS).sort()).toEqual(Object.keys(MOVEMENT_LABEL).sort())
    for (const [k, label] of Object.entries(LEDGER_REASONS)) expect(label).toBe(MOVEMENT_LABEL[k as keyof typeof MOVEMENT_LABEL])
  })
})
