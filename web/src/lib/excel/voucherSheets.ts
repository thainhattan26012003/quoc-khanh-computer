import ExcelJS from 'exceljs'

import { cellValue } from './cell'
import { escapeCell, parseVndCell, unescapeCell } from './rowToProduct'

type TemplateProduct = { sku: string; name: string; stockQty: number }
export type SheetType = 'opening' | 'stocktake'
export type SheetLine = { sku: string; qty: number; unitCost?: number }
export type SheetError = { row: number; message: string }

const COLUMNS: Record<SheetType, { headers: string[]; qty: string; cost?: string; sheet: string }> = {
  opening: { headers: ['SKU', 'Tên', 'Số lượng', 'Giá nhập (chưa VAT)'], qty: 'Số lượng', cost: 'Giá nhập (chưa VAT)', sheet: 'Tồn đầu kỳ' },
  stocktake: { headers: ['SKU', 'Tên', 'Tồn hệ thống', 'Số đếm'], qty: 'Số đếm', sheet: 'Kiểm kê' },
}

function build(type: SheetType, products: TemplateProduct[]): ExcelJS.Workbook {
  const spec = COLUMNS[type]
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet(spec.sheet)
  ws.addRow(spec.headers)
  ws.getRow(1).font = { bold: true }
  ws.views = [{ state: 'frozen', ySplit: 1 }]
  ws.columns = [16, 48, 16, 22].map((width) => ({ width }))
  // Opening: a product without stock has nothing to open, so its quantity stays empty (the row is skipped on upload).
  for (const p of products) ws.addRow([escapeCell(p.sku), escapeCell(p.name), type === 'opening' && p.stockQty <= 0 ? null : p.stockQty, null])
  ws.getColumn(4).numFmt = '#,##0'
  return wb
}

/** Opening balances: the quantity column starts at the current stock (left empty at 0), the purchase price (ex-VAT) is for the accountant to fill. */
export const openingTemplate = (products: TemplateProduct[]) => build('opening', products)
/** Stocktake: the system stock is shown, the counted column is left empty. */
export const stocktakeTemplate = (products: TemplateProduct[]) => build('stocktake', products)

const isBlank = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')

/** A whole number >= 0 from a number or a numeric string; anything else is NaN. */
function parseCount(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(String(v).trim().replace(',', '.'))
  return Number.isInteger(n) && n >= 0 ? n : NaN
}

/**
 * Reads a filled template. A row with an empty quantity/count is dropped; bad numbers, a missing price on an
 * opening row and a SKU on several rows are errors carrying the worksheet row number.
 */
export function parseVoucherSheet(ws: ExcelJS.Worksheet, type: SheetType): { lines: SheetLine[]; errors: SheetError[] } {
  const spec = COLUMNS[type]
  const header = new Map<string, number>()
  ws.getRow(1).eachCell((cell, col) => {
    const label = String(cellValue(cell.value) ?? '').trim()
    if (label) header.set(label, col)
  })
  const missing = ['SKU', spec.qty, ...(spec.cost ? [spec.cost] : [])].filter((h) => !header.has(h))
  if (missing.length) return { lines: [], errors: [{ row: 1, message: `Thiếu cột ${missing.join(', ')} ở dòng đầu` }] }
  const at = (r: number, label: string) => cellValue(ws.getRow(r).getCell(header.get(label) as number).value)

  const errors: SheetError[] = []
  const rows: { row: number; sku: string; qty: number; unitCost?: number }[] = []
  for (let r = 2; r <= ws.rowCount; r++) {
    const rawQty = at(r, spec.qty)
    if (isBlank(rawQty)) continue
    const rawSku = at(r, 'SKU')
    const sku = isBlank(rawSku) ? '' : unescapeCell(String(rawSku).trim())
    const problems: string[] = []
    if (!sku) problems.push('Thiếu SKU')
    const qty = parseCount(rawQty)
    if (Number.isNaN(qty)) problems.push(`${spec.qty} phải là số nguyên từ 0 trở lên`)
    let unitCost: number | undefined
    if (spec.cost) {
      const rawCost = at(r, spec.cost)
      if (isBlank(rawCost)) problems.push('Thiếu giá nhập')
      else {
        const cost = parseVndCell(rawCost)
        if (cost === undefined || Number.isNaN(cost)) problems.push('Giá nhập không hợp lệ')
        else unitCost = cost
      }
    }
    if (problems.length) errors.push({ row: r, message: problems.join('; ') })
    else rows.push({ row: r, sku, qty, ...(unitCost === undefined ? {} : { unitCost }) })
  }

  const rowsBySku = new Map<string, number[]>()
  for (const { row, sku } of rows) rowsBySku.set(sku, [...(rowsBySku.get(sku) ?? []), row])
  const lines: SheetLine[] = []
  for (const { row, sku, qty, unitCost } of rows) {
    const same = rowsBySku.get(sku) ?? []
    if (same.length > 1) errors.push({ row, message: `SKU ${sku} bị trùng ở các dòng ${same.join(', ')}; giữ lại một dòng` })
    else lines.push({ sku, qty, ...(unitCost === undefined ? {} : { unitCost }) })
  }
  errors.sort((a, b) => a.row - b.row)
  return { lines, errors }
}
