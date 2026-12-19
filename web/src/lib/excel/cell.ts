import type ExcelJS from 'exceljs'

/** exceljs cells can be rich text, formulas, hyperlinks, dates: flatten to a plain value. */
export function cellValue(v: ExcelJS.CellValue): unknown {
  if (v === null || v === undefined) return undefined
  if (typeof v === 'object' && !(v instanceof Date)) {
    if ('result' in v) return cellValue(v.result as ExcelJS.CellValue)
    if ('richText' in v) return v.richText.map((r) => r.text).join('')
    if ('text' in v) return String(v.text)
    return undefined
  }
  return v
}
