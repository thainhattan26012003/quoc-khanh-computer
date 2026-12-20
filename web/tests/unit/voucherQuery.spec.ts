import { describe, expect, it } from 'vitest'

import { parseVoucherQuery, voucherListHref } from '@/lib/staff/voucherList'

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
