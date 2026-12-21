// Hàm thuần, chạy được ở trình duyệt: hộp thoại "Dán từ Excel" của trình soạn phiếu (kế hoạch mục 4.7c, 5.2).
import { stripVietnamese } from '@/lib/domain/text'
import { PRICED_TYPES, VOUCHER_TYPES, type VoucherType } from '@/lib/inventory/voucherTypes'

import type { ProductIndexItem } from './productIndex'

export type PastedLine = { productId: number; sku: string; name: string; qty: number; unitCost?: number }

const MAX_QTY = 1_000_000

/**
 * Số kiểu Việt: "1.200.000" và "1,200,000" là nghìn; "1,5" và "1.5" là số lẻ; "1.200,5" là nghìn và số lẻ.
 * Bỏ dấu cách và ký hiệu tiền. Không phải số thì NaN.
 */
export function parseVnNumber(raw: string): number {
  const s = raw.replace(/[\s\u00a0₫đ]/gi, '')
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) return Number(s.replace(/\./g, '').replace(',', '.'))
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return Number(s.replace(/,/g, ''))
  if (/^-?\d+([.,]\d+)?$/.test(s)) return Number(s.replace(',', '.'))
  return Number.NaN
}

/** Ô của một dòng: tách bằng tab; dòng không có tab thì tách bằng từ 2 dấu cách trở lên. */
const cellsOf = (line: string) => (line.includes('\t') ? line.split('\t') : line.trim().split(/ {2,}/)).map((c) => c.trim())

/** Dòng tiêu đề chép từ Excel: ô đầu có chữ "sku" (vd. "Mã SKU (bắt buộc)") hoặc là "Mã hàng"; không phân biệt hoa thường, dấu. */
const isHeader = (cells: string[]) => {
  const first = stripVietnamese(cells[0] ?? '').replace(/\s+/g, ' ').trim()
  return first.includes('sku') || first === 'ma hang'
}

/**
 * Mỗi dòng: SKU, số lượng, [đơn giá]. Bỏ dòng trống và dòng tiêu đề (ô đầu có chữ "SKU" hoặc là "Mã hàng", và không phải
 * một SKU trong danh mục).
 * Số dòng trong lỗi là số dòng của văn bản dán (tính cả dòng trống và tiêu đề), như người dùng thấy trong Excel.
 * Thứ tự kiểm một dòng: SKU có trong danh mục → số lượng → đơn giá (loại cần giá) → SKU đã có ở dòng trước.
 */
export function parsePastedLines(
  text: string,
  type: VoucherType,
  index: ProductIndexItem[],
): { lines: PastedLine[]; errors: { row: number; message: string }[] } {
  const exact = new Map(index.map((p) => [p.sku, p]))
  const folded = new Map<string, ProductIndexItem>()
  for (const p of index) if (!folded.has(p.sku.toLowerCase())) folded.set(p.sku.toLowerCase(), p)
  const find = (sku: string) => exact.get(sku) ?? folded.get(sku.toLowerCase())

  const isSet = VOUCHER_TYPES[type].direction === 'set'
  const priced = PRICED_TYPES.includes(type)
  const qtyMessage = isSet ? 'Số lượng phải là số nguyên, không âm' : 'Số lượng phải là số nguyên lớn hơn 0'

  const lines: PastedLine[] = []
  const errors: { row: number; message: string }[] = []
  const rowOf = new Map<number, number>()

  text.split(/\r?\n/).forEach((line, i) => {
    const row = i + 1
    const cells = cellsOf(line)
    // SKU có chữ "sku" (vd. SKU-001) mà nằm trong danh mục là dòng hàng thật, không phải tiêu đề.
    if (cells.every((c) => c === '') || (isHeader(cells) && !find(cells[0]))) return
    const fail = (message: string) => errors.push({ row, message })

    const [sku = '', qtyRaw = '', costRaw = ''] = cells
    if (!sku) return fail('Thiếu SKU')
    const product = find(sku)
    if (!product) return fail(`Không tìm thấy SKU ${sku}`)

    const qty = parseVnNumber(qtyRaw)
    if (!Number.isInteger(qty) || (isSet ? qty < 0 : qty <= 0)) return fail(qtyMessage)
    if (qty > MAX_QTY) return fail('Số lượng tối đa 1.000.000')

    let unitCost: number | undefined
    if (priced) {
      if (!costRaw) return fail('Thiếu đơn giá')
      unitCost = parseVnNumber(costRaw)
      if (!Number.isFinite(unitCost) || unitCost < 0) return fail('Đơn giá không hợp lệ')
    }

    const first = rowOf.get(product.id)
    if (first !== undefined) return fail(`SKU ${product.sku} lặp ở dòng ${first}`)
    rowOf.set(product.id, row)
    lines.push({ productId: product.id, sku: product.sku, name: product.name, qty, ...(priced ? { unitCost } : {}) })
  })

  return { lines, errors }
}
