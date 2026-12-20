import type ExcelJS from 'exceljs'

import { dmyHm } from '@/components/staff/ui/fmt'
import type { LedgerListRow } from '@/lib/staff/ledgerList'
import { buildSheet, periodLabel } from './reportSheets'
import { escapeCell } from './rowToProduct'

/**
 * File "Sổ kho" (nút Tải Excel ở /admin/kho/so-kho): mỗi dòng sổ một dòng, cùng thứ tự với màn hình (mới nhất trước).
 * Dòng đã hủy ghi "Đã hủy" ở cột Trạng thái. Không có dòng tổng: cộng số lượng của nhiều mã không có nghĩa.
 */
export function ledgerWorkbook(company: string, from: string, to: string, rows: LedgerListRow[]): ExcelJS.Workbook {
  const wb = buildSheet({
    sheet: 'Sổ kho',
    company,
    title: `SỔ KHO. ${periodLabel(from, to)}`,
    columns: [
      { header: 'STT', width: 6 },
      { header: 'Thời điểm', width: 17 },
      { header: 'Chứng từ', width: 16 },
      { header: 'SKU', width: 16 },
      { header: 'Tên hàng', width: 44 },
      { header: 'Lý do', width: 18 },
      { header: 'Số lượng đổi', width: 12, money: true },
      { header: 'Đơn giá vốn', width: 14 },
      { header: 'Giá trị đổi', width: 16, money: true },
      { header: 'Tồn sau', width: 10, money: true },
      { header: 'Giá trị tồn sau', width: 16, money: true },
      { header: 'Trạng thái', width: 10 },
      { header: 'Người thực hiện', width: 20 },
      { header: 'Ghi chú', width: 30 },
    ],
    rows: rows.map((r, i) => [
      i + 1,
      dmyHm(r.occurredAt),
      r.docCode ? escapeCell(r.docCode) : null,
      escapeCell(r.sku),
      escapeCell(r.name),
      r.reasonLabel,
      r.qtyChange,
      r.unitCost,
      r.valueChange,
      r.qtyAfter,
      r.valueAfter,
      r.cancelled ? 'Đã hủy' : null,
      r.user == null ? null : escapeCell(r.user),
      r.note == null ? null : escapeCell(r.note),
    ]),
  })
  // Đơn giá vốn giữ tới 2 số lẻ: số nguyên không có phần lẻ, còn lại 2 chữ số.
  wb.worksheets[0].getColumn(8).eachCell((cell, row) => {
    if (row > 4 && typeof cell.value === 'number') cell.numFmt = Number.isInteger(cell.value) ? '#,##0' : '#,##0.00'
  })
  return wb
}
