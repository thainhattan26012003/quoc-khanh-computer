import ExcelJS from 'exceljs'

import { escapeCell } from './rowToProduct'
import type { StockCardLine, StockSummaryRow } from '@/lib/inventory/reports'

type Cell = string | number | null
type Column = { header: string; width: number; money?: boolean }
export type SheetSpec = {
  sheet: string
  company: string
  /** Dòng 2: tên báo cáo và kỳ. */
  title: string
  columns: Column[]
  rows: Cell[][]
  /** Dòng tổng: nhãn ở cột đầu, số ở các cột chỉ định (chỉ số cột, từ 0). */
  totals?: Cell[]
}

const dmy = (day: string) => day.split('-').reverse().join('/')
export const periodLabel = (from: string, to: string) => `Từ ngày ${dmy(from)} đến ngày ${dmy(to)}`

/** Khung chung của các file báo cáo: dòng 1 công ty, dòng 2 tên + kỳ, dòng 4 tiêu đề, dữ liệu, dòng tổng. */
export function buildSheet(spec: SheetSpec): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet(spec.sheet)
  ws.addRow([escapeCell(spec.company)])
  ws.addRow([spec.title])
  ws.addRow([])
  ws.addRow(spec.columns.map((c) => c.header))
  ws.getRow(1).font = { bold: true, size: 13 }
  ws.getRow(2).font = { bold: true }
  ws.getRow(4).font = { bold: true }
  ws.getRow(4).alignment = { wrapText: true, vertical: 'middle' }
  ws.views = [{ state: 'frozen', ySplit: 4 }]
  ws.columns = spec.columns.map((c) => ({ width: c.width }))
  for (const r of spec.rows) ws.addRow(r)
  if (spec.totals) {
    const t = ws.addRow(spec.totals)
    t.font = { bold: true }
  }
  spec.columns.forEach((c, i) => {
    if (c.money) ws.getColumn(i + 1).numFmt = '#,##0'
  })
  return wb
}

const NXT_COLUMNS: Column[] = [
  { header: 'STT', width: 6 },
  { header: 'SKU', width: 16 },
  { header: 'Tên hàng', width: 44 },
  { header: 'Đơn vị', width: 8 },
  { header: 'Tồn đầu kỳ (SL)', width: 12, money: true },
  { header: 'Tồn đầu kỳ (giá trị)', width: 16, money: true },
  { header: 'Nhập (SL)', width: 12, money: true },
  { header: 'Nhập (giá trị)', width: 16, money: true },
  { header: 'Xuất (SL)', width: 12, money: true },
  { header: 'Xuất (giá trị)', width: 16, money: true },
  { header: 'Tồn cuối kỳ (SL)', width: 12, money: true },
  { header: 'Tồn cuối kỳ (giá trị)', width: 16, money: true },
]

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

export function nhapXuatTonWorkbook(company: string, from: string, to: string, rows: StockSummaryRow[]): ExcelJS.Workbook {
  const col = (f: (r: StockSummaryRow) => number) => sum(rows.map(f))
  return buildSheet({
    sheet: 'Nhập xuất tồn',
    company,
    title: `BÁO CÁO NHẬP – XUẤT – TỒN. ${periodLabel(from, to)}`,
    columns: NXT_COLUMNS,
    rows: rows.map((r, i) => [i + 1, escapeCell(r.sku), escapeCell(r.name), 'Cái', r.openQty, r.openValue, r.inQty, r.inValue, r.outQty, r.outValue, r.closeQty, r.closeValue]),
    totals: ['Tổng cộng', null, null, null, col((r) => r.openQty), col((r) => r.openValue), col((r) => r.inQty), col((r) => r.inValue), col((r) => r.outQty), col((r) => r.outValue), col((r) => r.closeQty), col((r) => r.closeValue)],
  })
}

const CARD_COLUMNS: Column[] = [
  { header: 'Ngày', width: 12 },
  { header: 'Chứng từ', width: 16 },
  { header: 'Diễn giải', width: 44 },
  { header: 'Nhập (SL)', width: 12, money: true },
  { header: 'Xuất (SL)', width: 12, money: true },
  { header: 'Đơn giá vốn', width: 14 },
  { header: 'Nhập (giá trị)', width: 16, money: true },
  { header: 'Xuất (giá trị)', width: 16, money: true },
  { header: 'Tồn (SL)', width: 12, money: true },
  { header: 'Tồn (giá trị)', width: 16, money: true },
]

export function theKhoWorkbook(
  company: string,
  product: { sku: string; name: string },
  from: string,
  to: string,
  open: { qty: number; value: number },
  lines: StockCardLine[],
): ExcelJS.Workbook {
  const wb = buildSheet({
    sheet: 'Thẻ kho',
    company,
    title: `THẺ KHO ${product.sku} – ${product.name}. ${periodLabel(from, to)}`,
    columns: CARD_COLUMNS,
    rows: [
      [null, null, 'Tồn đầu kỳ', null, null, null, null, null, open.qty, open.value],
      ...lines.map((l) => [l.date, escapeCell(l.docCode), escapeCell(l.description), l.inQty, l.outQty, l.unitCost, l.inValue, l.outValue, l.balanceQty, l.balanceValue]),
    ],
    totals: [null, null, 'Tổng cộng', sum(lines.map((l) => l.inQty)), sum(lines.map((l) => l.outQty)), null, sum(lines.map((l) => l.inValue)), sum(lines.map((l) => l.outValue)), lines.at(-1)?.balanceQty ?? open.qty, lines.at(-1)?.balanceValue ?? open.value],
  })
  wb.worksheets[0].getColumn(6).numFmt = '#,##0.##'
  return wb
}
