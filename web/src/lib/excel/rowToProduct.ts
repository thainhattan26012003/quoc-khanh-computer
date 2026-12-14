import { stripVietnamese } from '@/lib/domain/text'

export const EXCEL_COLUMNS = [
  'SKU',
  'Tên',
  'Danh mục',
  'Hãng',
  'Giá bán',
  'Giá gốc',
  'Tồn',
  'Tồn lúc xuất',
  'Bảo hành (tháng)',
  'Thông số ngắn',
  'Trạng thái',
] as const

/**
 * Every export carries an id in a hidden sheet. Stock edits from one export apply at most once in total:
 * a re-import applies only what that export has not applied yet.
 */
export const EXPORT_ID_SHEET = '_xuat'

export type ProductInput = {
  sku: string
  name?: string
  categoryName?: string
  brandName?: string
  price?: number | null
  compareAtPrice?: number | null
  contactForPrice?: boolean
  stockQty?: number
  /** Stock at export time (read-only column): the base for the delta rule on import. */
  stockAtExport?: number
  warrantyMonths?: number
  shortSpecs?: string
  status?: 'draft' | 'published'
}

const isBlank = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '')

/** '12.490.000', '12,490,000', '12490000 ₫' or a number -> integer VND. Blank -> undefined, invalid -> NaN. */
export function parseVndCell(v: unknown): number | undefined {
  if (isBlank(v)) return undefined
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? Math.round(v) : NaN
  const digits = String(v).replace(/[.,\s₫đ]|vnd/gi, '')
  return /^\d+$/.test(digits) ? Number(digits) : NaN
}

function parseIntCell(v: unknown): number | undefined {
  if (isBlank(v)) return undefined
  const n = typeof v === 'number' ? v : Number(String(v).trim())
  return Number.isInteger(n) && n >= 0 ? n : NaN
}

/** Stock cells may be negative: oversold or pre-order items export as such and must re-import cleanly. */
function parseStockCell(v: unknown): number | undefined {
  if (isBlank(v)) return undefined
  const n = typeof v === 'number' ? v : Number(String(v).trim())
  return Number.isInteger(n) ? n : NaN
}

const FORMULA_START = /^'*[=+\-@\t\r]/

/** Export guard: a text cell that Excel would read as a formula gets a leading apostrophe. */
export function escapeCell(s: string): string {
  return FORMULA_START.test(s) ? `'${s}` : s
}

/** Import side of escapeCell: strip exactly one leading apostrophe that guards a formula-like value. */
export function unescapeCell(s: string): string {
  return s.startsWith("'") && FORMULA_START.test(s) ? s.slice(1) : s
}

const text = (v: unknown): string | undefined => {
  if (isBlank(v)) return undefined
  const s = String(v)
  // Trim first, but never trim away the characters escapeCell guards (tab/CR are leading triggers).
  return unescapeCell(s.startsWith("'") ? s.trimEnd() : s.trim())
}

const STATUS: Record<string, 'draft' | 'published'> = {
  'da dang': 'published',
  'dang ban': 'published',
  published: 'published',
  nhap: 'draft',
  draft: 'draft',
}

export function rowToProduct(row: Record<string, unknown>): { data: ProductInput; errors: string[] } {
  const errors: string[] = []
  const sku = text(row['SKU'])
  if (!sku) errors.push('Thiếu SKU')
  const data: ProductInput = { sku: sku ?? '' }

  const name = text(row['Tên'])
  if (name) data.name = name
  const categoryName = text(row['Danh mục'])
  if (categoryName) data.categoryName = categoryName
  const brandName = text(row['Hãng'])
  if (brandName) data.brandName = brandName
  const shortSpecs = text(row['Thông số ngắn'])
  if (shortSpecs) data.shortSpecs = shortSpecs

  const rawPrice = row['Giá bán']
  if (typeof rawPrice === 'string' && stripVietnamese(rawPrice) === 'lien he') {
    // Keep any stored price: only the flag changes.
    data.contactForPrice = true
  } else {
    const price = parseVndCell(rawPrice)
    if (Number.isNaN(price)) errors.push('Giá bán không hợp lệ')
    else if (price !== undefined) data.price = price
  }

  const compare = parseVndCell(row['Giá gốc'])
  if (Number.isNaN(compare)) errors.push('Giá gốc không hợp lệ')
  else if (compare !== undefined) data.compareAtPrice = compare

  const stock = parseStockCell(row['Tồn'])
  if (Number.isNaN(stock)) errors.push('Tồn không hợp lệ')
  else if (stock !== undefined) data.stockQty = stock

  const atExport = parseStockCell(row['Tồn lúc xuất'])
  if (Number.isNaN(atExport)) errors.push('Tồn lúc xuất không hợp lệ')
  else if (atExport !== undefined) data.stockAtExport = atExport

  const warranty = parseIntCell(row['Bảo hành (tháng)'])
  if (Number.isNaN(warranty)) errors.push('Bảo hành không hợp lệ')
  else if (warranty !== undefined) data.warrantyMonths = warranty

  const status = text(row['Trạng thái'])
  if (status) {
    const s = STATUS[stripVietnamese(status)]
    if (s) data.status = s
    else errors.push('Trạng thái không hợp lệ')
  }
  return { data, errors }
}

/** Case- and diacritic-insensitive name lookup. */
export function resolveByName<T extends string | number>(
  items: { id: T; name: string }[],
  name: string,
): T | undefined {
  const key = stripVietnamese(name)
  return items.find((i) => stripVietnamese(i.name) === key)?.id
}
