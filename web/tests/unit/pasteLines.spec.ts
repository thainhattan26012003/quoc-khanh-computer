import { describe, expect, it } from 'vitest'

import { parsePastedLines } from '@/lib/staff/pasteLines'
import type { ProductIndexItem } from '@/lib/staff/productIndex'

const item = (id: number, sku: string, name: string): ProductIndexItem => ({
  id,
  sku,
  name,
  stockQty: 0,
  avgCost: 0,
  vatRate: null,
  lastCost: null,
  price: null,
})

const index: ProductIndexItem[] = [item(1, 'G304-BK', 'Chuột Logitech G304'), item(2, 'K120', 'Bàn phím Logitech K120')]

describe('parsePastedLines', () => {
  it('dữ liệu bẩn từ Excel: tiêu đề, số kiểu Việt, dấu cách thừa, dòng trống, SKU lạ, SKU lặp, số lẻ', () => {
    const r = parsePastedLines(
      'SKU\tSL\tĐơn giá\n G304-BK \t10\t620.000\nK120\t2\t1,200,000\n\nXYZ\t1\t5\nK120\t3\t9\nG304-BK\t1,5\t1',
      'purchase',
      index,
    )
    expect(r.lines).toEqual([
      { productId: 1, sku: 'G304-BK', name: expect.any(String), qty: 10, unitCost: 620000 },
      { productId: 2, sku: 'K120', name: expect.any(String), qty: 2, unitCost: 1200000 },
    ])
    expect(r.errors).toEqual([
      { row: 5, message: 'Không tìm thấy SKU XYZ' },
      { row: 6, message: 'SKU K120 lặp ở dòng 3' },
      { row: 7, message: 'Số lượng phải là số nguyên lớn hơn 0' },
    ])
  })

  it('kiểm kê và tồn đầu kỳ nhận số 0', () => {
    expect(parsePastedLines('G304-BK\t0', 'stocktake', index).lines[0].qty).toBe(0)
    expect(parsePastedLines('G304-BK\t0\t100', 'opening', index).lines[0]).toMatchObject({ qty: 0, unitCost: 100 })
  })

  it('loại cần giá mà thiếu đơn giá là lỗi; loại không cần giá bỏ qua cột giá', () => {
    expect(parsePastedLines('G304-BK\t5', 'purchase', index).errors[0].message).toBe('Thiếu đơn giá')
    expect(parsePastedLines('G304-BK\t5\t', 'opening', index).errors[0].message).toBe('Thiếu đơn giá')
    const xh = parsePastedLines('G304-BK\t5\t999', 'write_off', index)
    expect(xh.errors).toEqual([])
    expect(xh.lines).toEqual([{ productId: 1, sku: 'G304-BK', name: 'Chuột Logitech G304', qty: 5 }])
  })

  it('số lượng tối đa 1.000.000; số âm, chữ, ô trống là lỗi', () => {
    expect(parsePastedLines('G304-BK\t99999999', 'write_off', index).errors[0].message).toBe('Số lượng tối đa 1.000.000')
    expect(parsePastedLines('G304-BK\t1.000.000', 'write_off', index).lines[0].qty).toBe(1_000_000)
    expect(parsePastedLines('G304-BK\t-2', 'write_off', index).errors[0].message).toBe('Số lượng phải là số nguyên lớn hơn 0')
    expect(parsePastedLines('G304-BK\t-2', 'stocktake', index).errors[0].message).toBe('Số lượng phải là số nguyên, không âm')
    expect(parsePastedLines('G304-BK\tba', 'write_off', index).errors[0].message).toBe('Số lượng phải là số nguyên lớn hơn 0')
    expect(parsePastedLines('G304-BK\t\t5', 'purchase', index).errors[0].message).toBe('Số lượng phải là số nguyên lớn hơn 0')
    expect(parsePastedLines('G304-BK\t2\tabc', 'purchase', index).errors[0].message).toBe('Đơn giá không hợp lệ')
    expect(parsePastedLines('G304-BK\t2\t-5', 'purchase', index).errors[0].message).toBe('Đơn giá không hợp lệ')
  })

  it('tách bằng từ 2 dấu cách trở lên khi không có tab; đọc số kiểu Việt', () => {
    const r = parsePastedLines('  G304-BK   3   1.250.000\nK120  4  15,5', 'purchase', index)
    expect(r.errors).toEqual([])
    expect(r.lines.map((l) => [l.sku, l.qty, l.unitCost])).toEqual([
      ['G304-BK', 3, 1250000],
      ['K120', 4, 15.5],
    ])
  })

  it('SKU không phân biệt hoa thường; thiếu SKU là lỗi; dòng CRLF của Excel', () => {
    const r = parsePastedLines('g304-bk\t1\t5\r\n\t2\t5\r\n', 'purchase', index)
    expect(r.lines).toEqual([{ productId: 1, sku: 'G304-BK', name: 'Chuột Logitech G304', qty: 1, unitCost: 5 }])
    expect(r.errors).toEqual([{ row: 2, message: 'Thiếu SKU' }])
  })

  it('văn bản rỗng: không dòng, không lỗi', () => {
    expect(parsePastedLines('  \n\n', 'purchase', index)).toEqual({ lines: [], errors: [] })
  })
})

describe('parsePastedLines: dòng tiêu đề', () => {
  it('bỏ dòng có ô đầu chứa "sku" (không phân biệt hoa thường, dấu) hoặc là "Mã hàng"', () => {
    for (const head of ['SKU', 'Mã SKU', 'sku sản phẩm', 'Mã SKU (bắt buộc)', 'SKU\u00a0', 'Mã hàng', 'mã hàng', 'MA HANG']) {
      const r = parsePastedLines(`${head}\tSố lượng\tĐơn giá\nG304-BK\t2\t5`, 'purchase', index)
      expect(r.errors, head).toEqual([])
      expect(r.lines.map((l) => l.sku), head).toEqual(['G304-BK'])
    }
  })

  it('ô đầu là SKU thật không bị coi là tiêu đề', () => {
    const r = parsePastedLines('Mã hàng hóa\t2', 'write_off', index)
    expect(r.errors).toEqual([{ row: 1, message: 'Không tìm thấy SKU Mã hàng hóa' }])
  })

  it('SKU có chữ "sku" nằm trong danh mục là dòng hàng thật, không phải tiêu đề', () => {
    const idx = [...index, item(3, 'SKU-001', 'Cáp HDMI'), item(4, 'sku-002', 'Cáp DP')]
    const r = parsePastedLines('SKU\tSL\nSKU-001\t4\nSKU-002\t1\nG304-BK\t2', 'write_off', idx)
    expect(r.errors).toEqual([])
    expect(r.lines.map((l) => [l.sku, l.qty])).toEqual([
      ['SKU-001', 4],
      ['sku-002', 1],
      ['G304-BK', 2],
    ])
  })
})
