import ExcelJS from 'exceljs'

import { escapeCell } from './rowToProduct'
import { COGS_ADJUST_LABEL, PROFIT_GROUP_LABEL, type GrossProfit, type InvoiceRow, type ProfitGroup, type ProfitRow, type StockCardLine, type StockSummaryRow } from '@/lib/inventory/reports'

type Cell = string | number | null
type Column = { header: string; width: number; money?: boolean }
export type SheetSpec = {
  sheet: string
  company: string
  /** Dòng 2: tên báo cáo và kỳ. */
  title: string
  /** Dòng 3: cảnh báo về số liệu (để trống khi không có). */
  note?: string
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
  ws.addRow(spec.note ? [escapeCell(spec.note)] : [])
  if (spec.note) ws.getRow(3).font = { italic: true, color: { argb: 'FFB91C1C' } }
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
  // Unit costs carry up to 2 decimals: whole numbers without a trailing separator, the rest with 2 places.
  const ws = wb.worksheets[0]
  ws.getColumn(6).eachCell((cell, row) => {
    if (row > 4 && typeof cell.value === 'number') cell.numFmt = Number.isInteger(cell.value) ? '#,##0' : '#,##0.00'
  })
  return wb
}

export function laiGopWorkbook(
  company: string,
  from: string,
  to: string,
  group: ProfitGroup,
  result: GrossProfit,
  warnings: string[] = [],
): ExcelJS.Workbook {
  const row = (r: ProfitRow): Cell[] => [escapeCell(r.label), r.revenue, r.cogs, r.profit, r.margin]
  const wb = buildSheet({
    sheet: 'Lãi gộp',
    company,
    title: `BÁO CÁO LÃI GỘP THEO ${PROFIT_GROUP_LABEL[group].toUpperCase()} (doanh thu chưa VAT). ${periodLabel(from, to)}`,
    columns: [
      { header: PROFIT_GROUP_LABEL[group], width: 44 },
      { header: 'Doanh thu chưa VAT', width: 20, money: true },
      { header: 'Giá vốn', width: 20, money: true },
      { header: 'Lãi gộp', width: 20, money: true },
      { header: 'Tỷ suất lãi gộp', width: 14 },
    ],
    note: warnings.length ? warnings.join('. ') : undefined,
    rows: result.rows.map(row),
    totals: row(result.total),
  })
  const ws = wb.worksheets[0]
  ws.getColumn(5).numFmt = '0.0%'
  if (result.cogsAdjust !== 0) ws.addRow([`Trong đó: ${COGS_ADJUST_LABEL}`, null, result.cogsAdjust])
  ws.addRow([])
  for (const [label, value] of [
    ['Trừ: xuất hủy', result.writeOff],
    ['Trừ: thiếu hụt kiểm kê (thừa ghi âm)', result.stocktakeDiff],
    ['Lãi gộp sau hao hụt', result.afterLosses],
  ] as const) {
    const r = ws.addRow([label, null, null, value])
    r.getCell(4).numFmt = '#,##0'
  }
  ws.getRow(ws.rowCount).font = { bold: true }
  return wb
}

export function bangKeMuaVaoWorkbook(company: string, from: string, to: string, rows: InvoiceRow[]): ExcelJS.Workbook {
  return buildSheet({
    sheet: 'Bảng kê mua vào',
    company,
    title: `BẢNG KÊ HÓA ĐƠN, CHỨNG TỪ HÀNG HÓA, DỊCH VỤ MUA VÀO. ${periodLabel(from, to)}`,
    columns: [
      { header: 'STT', width: 6 },
      { header: 'Phiếu kho', width: 16 },
      { header: 'Ký hiệu hóa đơn', width: 14 },
      { header: 'Số hóa đơn', width: 14 },
      { header: 'Ngày hóa đơn', width: 14 },
      { header: 'Tên người bán', width: 36 },
      { header: 'Mã số thuế', width: 16 },
      { header: 'Giá trị chưa thuế', width: 18, money: true },
      { header: 'Thuế suất (%)', width: 10 },
      { header: 'Thuế GTGT', width: 16, money: true },
    ],
    rows: rows.map((r, i) => [i + 1, escapeCell(r.docCode), escapeCell(r.invoiceSymbol), escapeCell(r.invoiceNo), r.invoiceDate, escapeCell(r.supplier), escapeCell(r.taxCode), r.amount, r.vatRate, r.vatAmount]),
    totals: ['Tổng cộng', null, null, null, null, null, null, sum(rows.map((r) => r.amount)), null, sum(rows.map((r) => r.vatAmount))],
  })
}
