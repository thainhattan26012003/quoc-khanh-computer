import type ExcelJS from 'exceljs'

import { EXPORT_ID_SHEET } from '@/lib/excel/rowToProduct'

/** Marks a hand-built workbook as one export, the way the export endpoint does. */
export function stampExport(wb: ExcelJS.Workbook, id: string = crypto.randomUUID()): string {
  const meta = wb.addWorksheet(EXPORT_ID_SHEET, { state: 'veryHidden' })
  meta.getCell('A1').value = id
  return id
}
