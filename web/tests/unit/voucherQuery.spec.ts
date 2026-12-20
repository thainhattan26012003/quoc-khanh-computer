import { describe, expect, it } from 'vitest'

import { activeFilterCount, isFirstUse, parseVoucherQuery, voucherListHref } from '@/lib/staff/voucherList'

describe('parseVoucherQuery', () => {
  it('trạng thái lạ về "all", trang âm về 1, loại đúng được giữ, 25 dòng một trang', () => {
    expect(parseVoucherQuery({ status: 'xyz', page: '-3', type: 'purchase' })).toEqual({
      status: 'all',
      page: 1,
      type: 'purchase',
      pageSize: 25,
    })
  })

  it('không có tham số: mặc định', () => {
    expect(parseVoucherQuery({})).toEqual({ status: 'all', page: 1, pageSize: 25 })
  })

  it('giữ trạng thái, loại, nhà cung cấp, trang hợp lệ; mảng lấy phần tử đầu', () => {
    expect(
      parseVoucherQuery({ status: ['draft', 'posted'], type: 'stocktake', supplier: '12', page: '3' }),
    ).toEqual({ status: 'draft', type: 'stocktake', supplierId: 12, page: 3, pageSize: 25 })
  })

  it('loại lạ, nhà cung cấp sai dạng, trang không phải số bị bỏ', () => {
    const q = parseVoucherQuery({ type: 'NM', supplier: '1e3', page: '2.5' })
    expect(q.type).toBeUndefined()
    expect(q.supplierId).toBeUndefined()
    expect(q.page).toBe(1)
    expect(parseVoucherQuery({ supplier: '1234567890' }).supplierId).toBeUndefined()
    expect(parseVoucherQuery({ page: '0' }).page).toBe(1)
  })

  it('q bỏ khoảng trắng hai đầu, cắt 60 ký tự; q rỗng bị bỏ', () => {
    const long = 'a'.repeat(80)
    expect(parseVoucherQuery({ q: `  ${long}  ` }).q).toBe('a'.repeat(60))
    expect(parseVoucherQuery({ q: '  0001234 ' }).q).toBe('0001234')
    expect(parseVoucherQuery({ q: '   ' }).q).toBeUndefined()
  })

  it('ngày sai bị bỏ, ngày đúng được giữ', () => {
    expect(parseVoucherQuery({ from: '2026-12-01', to: '2026-12-20' })).toMatchObject({
      from: '2026-12-01',
      to: '2026-12-20',
    })
    const bad = parseVoucherQuery({ from: '2026-02-30', to: '20/12/2026' })
    expect(bad.from).toBeUndefined()
    expect(bad.to).toBeUndefined()
    expect(parseVoucherQuery({ from: 'x' }).from).toBeUndefined()
  })

  it('năm dưới 1900 bị bỏ (năm 0000 làm ::date của Postgres lỗi 500)', () => {
    const q = parseVoucherQuery({ from: '0000-01-01', to: '0000-12-31' })
    expect(q.from).toBeUndefined()
    expect(q.to).toBeUndefined()
    expect(parseVoucherQuery({ from: '1899-12-31' }).from).toBeUndefined()
    expect(parseVoucherQuery({ from: '1900-01-01', to: '9999-12-31' })).toMatchObject({ from: '1900-01-01', to: '9999-12-31' })
  })

  it('q bỏ ký tự điều khiển (NUL làm ILIKE lỗi mã hóa UTF8)', () => {
    expect(parseVoucherQuery({ q: '\u0000' }).q).toBeUndefined()
    expect(parseVoucherQuery({ q: ' NM\u0000-26\u001f12\u007f ' }).q).toBe('NM-2612')
    expect(parseVoucherQuery({ q: '\tHD 1\n' }).q).toBe('HD 1')
  })
})

describe('activeFilterCount và isFirstUse', () => {
  const none = { all: 0, draft: 0, posted: 0, cancelled: 0 }
  it('trạng thái là tab, không tính là bộ lọc', () => {
    expect(activeFilterCount(parseVoucherQuery({ status: 'draft' }))).toBe(0)
    expect(activeFilterCount(parseVoucherQuery({ type: 'purchase', from: '2026-12-01', supplier: '3', q: 'x' }))).toBe(4)
  })
  it('lần đầu dùng: không lọc và chưa có phiếu nào, ở tab nào cũng vậy', () => {
    expect(isFirstUse(parseVoucherQuery({}), none)).toBe(true)
    expect(isFirstUse(parseVoucherQuery({ status: 'cancelled' }), none)).toBe(true)
  })
  it('không phải lần đầu: đang lọc (dù không ra phiếu nào) hoặc đã có phiếu', () => {
    expect(isFirstUse(parseVoucherQuery({ q: 'zzz' }), none)).toBe(false)
    expect(isFirstUse(parseVoucherQuery({}), { ...none, all: 1, posted: 1 })).toBe(false)
  })
})

describe('voucherListHref', () => {
  it('chỉ ghi tham số khác mặc định, trang 1 không ghi', () => {
    expect(voucherListHref({ status: 'all', page: 1, pageSize: 25 })).toBe('/admin/kho/phieu')
    expect(
      voucherListHref({ status: 'draft', type: 'purchase', from: '2026-12-01', supplierId: 4, q: 'NM 1', page: 2, pageSize: 25 }),
    ).toBe('/admin/kho/phieu?status=draft&type=purchase&from=2026-12-01&supplier=4&q=NM+1&page=2')
  })

  it('ghi đè từng phần: đổi tab thì về trang 1', () => {
    const q = parseVoucherQuery({ status: 'draft', type: 'write_off', page: '4' })
    expect(voucherListHref(q, { status: 'posted', page: 1 })).toBe('/admin/kho/phieu?status=posted&type=write_off')
  })
})
