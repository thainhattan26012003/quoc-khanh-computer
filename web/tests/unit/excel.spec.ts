import { describe, expect, it } from 'vitest'

import { EXCEL_COLUMNS, escapeCell, parseVndCell, resolveByName, rowToProduct } from '@/lib/excel/rowToProduct'

describe('parseVndCell', () => {
  it('reads dotted, comma, plain and numeric prices', () => {
    expect(parseVndCell('12.490.000')).toBe(12490000)
    expect(parseVndCell(12490000)).toBe(12490000)
    expect(parseVndCell('12,490,000')).toBe(12490000)
    expect(parseVndCell('12.490.000 ₫')).toBe(12490000)
    expect(parseVndCell('')).toBeUndefined()
    expect(parseVndCell(null)).toBeUndefined()
    expect(parseVndCell('abc')).toBeNaN()
    expect(parseVndCell(-5)).toBeNaN()
  })
})

describe('rowToProduct', () => {
  it('has the agreed columns', () => {
    expect(EXCEL_COLUMNS).toEqual([
      'SKU', 'Tên', 'Danh mục', 'Hãng', 'Giá bán', 'Giá gốc', 'Tồn', 'Bảo hành (tháng)', 'Thông số ngắn', 'Trạng thái',
    ])
  })

  it('turns a dotted price string and a number into the same value', () => {
    const a = rowToProduct({ SKU: 'A1', 'Giá bán': '12.490.000' })
    const b = rowToProduct({ SKU: 'A1', 'Giá bán': 12490000 })
    expect(a.errors).toEqual([])
    expect(a.data.price).toBe(12490000)
    expect(b.data.price).toBe(12490000)
  })

  it('reports a missing SKU', () => {
    const r = rowToProduct({ Tên: 'Chuột' })
    expect(r.errors).toContain('Thiếu SKU')
  })

  it('maps the other columns', () => {
    const r = rowToProduct({
      SKU: ' x-1 ', Tên: 'Laptop A', 'Danh mục': 'Laptop gaming', Hãng: 'ASUS', 'Giá bán': '20.000.000',
      'Giá gốc': 22000000, Tồn: '5', 'Bảo hành (tháng)': 24, 'Thông số ngắn': 'i5 · 16GB', 'Trạng thái': 'Đã đăng',
    })
    expect(r.errors).toEqual([])
    expect(r.data).toMatchObject({
      sku: 'x-1', name: 'Laptop A', categoryName: 'Laptop gaming', brandName: 'ASUS', price: 20000000,
      compareAtPrice: 22000000, stockQty: 5, warrantyMonths: 24, shortSpecs: 'i5 · 16GB', status: 'published',
    })
  })

  it('flags bad numbers and statuses', () => {
    const r = rowToProduct({ SKU: 'A', 'Giá bán': 'abc', Tồn: '2.5', 'Trạng thái': 'lung tung' })
    expect(r.errors).toEqual(expect.arrayContaining(['Giá bán không hợp lệ', 'Tồn không hợp lệ', 'Trạng thái không hợp lệ']))
  })

  it('treats "Liên hệ" as contact-for-price', () => {
    const r = rowToProduct({ SKU: 'A', 'Giá bán': 'Liên hệ' })
    expect(r.data.price).toBeUndefined() // the stored price is kept
    expect(r.data.contactForPrice).toBe(true)
  })
})

describe('resolveByName', () => {
  const map = [{ id: 1, name: 'Màn hình' }, { id: 2, name: 'Đồ họa' }]
  it('matches ignoring case and diacritics', () => {
    expect(resolveByName(map, 'man hinh')).toBe(1)
    expect(resolveByName(map, ' DO HOA ')).toBe(2)
    expect(resolveByName(map, 'khác')).toBeUndefined()
  })
})

describe('formula-injection guard', () => {
  it('escapes cells that would be formulas and leaves others alone', () => {
    expect(escapeCell('=HYPERLINK("x")')).toBe('\'=HYPERLINK("x")')
    for (const s of ['+1', '-1', '@a', '\tx', '\rx']) expect(escapeCell(s)).toBe("'" + s)
    expect(escapeCell('Laptop ASUS')).toBe('Laptop ASUS')
    expect(escapeCell("'Tis")).toBe("'Tis")
  })
  it('rowToProduct strips the single leading quote so a round-trip is exact', () => {
    const r = rowToProduct({ SKU: "'=A1", 'Tên': "'=HYPERLINK(\"x\")", 'Thông số ngắn': "'+1" })
    expect(r.data).toMatchObject({ sku: '=A1', name: '=HYPERLINK("x")', shortSpecs: '+1' })
    for (const s of ['=x', "'=x", "''-y", 'plain', "'Tis"]) {
      expect(rowToProduct({ SKU: 'A', 'Tên': escapeCell(s) }).data.name).toBe(s)
    }
  })
})

describe('stock columns', () => {
  it('still reads Tồn (negative allowed, to warn on a mismatch) and rejects non-integers', () => {
    const r = rowToProduct({ SKU: 'A', Tồn: -3 })
    expect(r.errors).toEqual([])
    expect(r.data).toMatchObject({ stockQty: -3 })
    expect(rowToProduct({ SKU: 'A', Tồn: 'x' }).errors).toContain('Tồn không hợp lệ')
  })

  it('ignores the old "Tồn lúc xuất" column of files exported before', () => {
    const r = rowToProduct({ SKU: 'A', Tồn: 4, 'Tồn lúc xuất': 'x' })
    expect(r.errors).toEqual([])
    expect(r.data).not.toHaveProperty('stockAtExport')
  })
})

describe('Trạng thái aliases', () => {
  it('reads "Đang bán" and "Đã đăng" as published, "Nháp" as draft', () => {
    expect(rowToProduct({ SKU: 'A', 'Trạng thái': 'Đang bán' }).data.status).toBe('published')
    expect(rowToProduct({ SKU: 'A', 'Trạng thái': 'Đã đăng' }).data.status).toBe('published')
    expect(rowToProduct({ SKU: 'A', 'Trạng thái': 'Nháp' }).data.status).toBe('draft')
  })
})
