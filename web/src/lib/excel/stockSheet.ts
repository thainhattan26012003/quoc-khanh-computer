import type ExcelJS from 'exceljs'

import { buildSheet } from './reportSheets'
import { escapeCell } from './rowToProduct'
import type { StockRow } from '@/lib/staff/stockList'

export const STOCK_STATUS_LABEL: Record<StockRow['status'], string> = {
  ok: 'Còn hàng',
  low: 'Sắp hết',
  out: 'Hết hàng',
  negative: 'Tồn âm',
}

const dmy = (day: string) => day.split('-').reverse().join('/')
/** Ngày Việt Nam của một thời điểm ISO (giờ VN = UTC+7, không đổi giờ mùa hè). */
const vnDayOf = (iso: string | null) => (iso ? dmy(new Date(Date.parse(iso) + 7 * 3600_000).toISOString().slice(0, 10)) : null)

/**
 * File "Tồn kho" (nút Tải Excel ở /admin/kho/ton-kho): mỗi mã một dòng như trên màn hình, mọi dòng khớp lọc, dòng
 * tổng số lượng và giá trị. `asOf` là ngày Việt Nam `YYYY-MM-DD`; `scope` (nếu có) mô tả bộ lọc đang dùng.
 */
export function stockWorkbook(company: string, rows: StockRow[], asOf: string, scope?: string): ExcelJS.Workbook {
  const sum = (f: (r: StockRow) => number) => rows.reduce((s, r) => s + f(r), 0)
  return buildSheet({
    sheet: 'Tồn kho',
    company,
    title: `TỒN KHO ĐẾN NGÀY ${dmy(asOf)}${scope ? `. ${scope}` : ''}`,
    columns: [
      { header: 'STT', width: 6 },
      { header: 'SKU', width: 16 },
      { header: 'Tên hàng', width: 44 },
      { header: 'Danh mục', width: 18 },
      { header: 'Tồn', width: 10, money: true },
      { header: 'Giá vốn BQ', width: 14, money: true },
      { header: 'Giá trị tồn', width: 16, money: true },
      { header: 'Bán 30 ngày', width: 10, money: true },
      { header: 'Đủ bán (ngày)', width: 10 },
      { header: 'Nhập cuối', width: 12 },
      { header: 'Xuất cuối', width: 12 },
      { header: 'Tình trạng', width: 12 },
      { header: 'Tồn lâu', width: 9 },
    ],
    rows: rows.map((r, i) => [
      i + 1,
      escapeCell(r.sku),
      escapeCell(r.name),
      r.category == null ? null : escapeCell(r.category),
      r.stockQty,
      r.avgCost,
      r.stockValue,
      r.sold30,
      r.daysLeft,
      vnDayOf(r.lastInAt),
      vnDayOf(r.lastOutAt),
      STOCK_STATUS_LABEL[r.status],
      r.slow ? 'Có' : null,
    ]),
    totals: ['Tổng cộng', null, null, null, sum((r) => r.stockQty), null, sum((r) => r.stockValue), null, null, null, null, null, null],
  })
}
