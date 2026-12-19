import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'

import { openingTemplate, parseVoucherSheet, stocktakeTemplate } from '@/lib/excel/voucherSheets'

const products = [
  { sku: 'A1', name: 'Chuột', stockQty: 5 },
  { sku: 'B2', name: 'Phím', stockQty: 0 },
]

function sheet(rows: unknown[][], kind: 'opening' | 'stocktake') {
  const wb = kind === 'opening' ? openingTemplate([]) : stocktakeTemplate([])
  const ws = wb.worksheets[0]
  for (const r of rows) ws.addRow(r)
  return ws
}

describe('voucher templates', () => {
  it('opening template: 4 columns, current stock prefilled, price column empty', () => {
    const ws = openingTemplate(products).worksheets[0]
    expect((ws.getRow(1).values as unknown[]).slice(1)).toEqual(['SKU', 'Tên', 'Số lượng', 'Giá nhập (chưa VAT)'])
    expect(ws.getRow(2).getCell(3).value).toBe(5)
    expect(ws.getRow(2).getCell(4).value).toBeNull()
    expect(ws.getRow(3).getCell(3).value).toBeNull() // stock 0: quantity left empty
  })
  it('stocktake template: 4 columns, system stock shown, count column empty', () => {
    const ws = stocktakeTemplate(products).worksheets[0]
    expect((ws.getRow(1).values as unknown[]).slice(1)).toEqual(['SKU', 'Tên', 'Tồn hệ thống', 'Số đếm'])
    expect(ws.getRow(2).getCell(3).value).toBe(5)
    expect(ws.getRow(3).getCell(3).value).toBe(0)
    expect(ws.getRow(2).getCell(4).value).toBeNull()
  })
  it('neutralises formula-like names and SKUs', () => {
    const ws = stocktakeTemplate([{ sku: '=A1', name: '+x', stockQty: 1 }]).worksheets[0]
    expect(ws.getRow(2).getCell(1).value).toBe("'=A1")
    expect(ws.getRow(2).getCell(2).value).toBe("'+x")
  })
})

describe('parseVoucherSheet', () => {
  it('reads valid stocktake rows and drops rows with an empty count', () => {
    const ws = sheet([['A1', 'Chuột', 5, 4], ['B2', 'Phím', 0, null], ['C3', 'x', 1, '7']], 'stocktake')
    expect(parseVoucherSheet(ws, 'stocktake')).toEqual({
      lines: [{ sku: 'A1', qty: 4 }, { sku: 'C3', qty: 7 }],
      errors: [],
    })
  })
  it('reads opening rows with unit cost', () => {
    const ws = sheet([['A1', 'Chuột', 5, '1.200.000'], ['B2', 'Phím', null, null]], 'opening')
    expect(parseVoucherSheet(ws, 'opening')).toEqual({ lines: [{ sku: 'A1', qty: 5, unitCost: 1200000 }], errors: [] })
  })
  it('flags negative, fractional and text counts with the row number', () => {
    const ws = sheet([['A1', 'a', 1, -1], ['B2', 'b', 1, 1.5], ['C3', 'c', 1, 'mười']], 'stocktake')
    const r = parseVoucherSheet(ws, 'stocktake')
    expect(r.lines).toEqual([])
    expect(r.errors.map((e) => e.row)).toEqual([2, 3, 4])
  })
  it('flags every row of a duplicated SKU', () => {
    const ws = sheet([['A1', 'a', 1, 1], ['B2', 'b', 1, 1], ['A1', 'a', 1, 2]], 'stocktake')
    const r = parseVoucherSheet(ws, 'stocktake')
    expect(r.errors.map((e) => e.row)).toEqual([2, 4])
    expect(r.errors[0].message).toContain('trùng')
  })
  it('opening: missing or negative unit cost is an error', () => {
    const ws = sheet([['A1', 'a', 1, null], ['B2', 'b', 1, -5], ['C3', 'c', 1, 0]], 'opening')
    const r = parseVoucherSheet(ws, 'opening')
    expect(r.errors.map((e) => e.row)).toEqual([2, 3])
    expect(r.lines).toEqual([{ sku: 'C3', qty: 1, unitCost: 0 }])
  })
  it('a row with a count but no SKU is an error', () => {
    const ws = sheet([[null, 'a', 1, 3]], 'stocktake')
    expect(parseVoucherSheet(ws, 'stocktake').errors).toEqual([{ row: 2, message: 'Thiếu SKU' }])
  })
  it('a sheet without the expected columns is an error', () => {
    const wb = new ExcelJS.Workbook()
    const ws = wb.addWorksheet('S')
    ws.addRow(['SKU', 'Tên'])
    expect(parseVoucherSheet(ws, 'stocktake').errors[0].row).toBe(1)
  })
})
