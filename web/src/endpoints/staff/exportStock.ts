import type { Payload } from 'payload'

import { stockWorkbook } from '@/lib/excel/stockSheet'
import { company } from '@/lib/inventory/printData'
import { vnDay } from '@/lib/inventory/voucherTypes'
import { loadStockRows, parseStockQuery, type StockFilter, type StockQuery } from '@/lib/staff/stockList'
import { staffEndpoint } from './respond'

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

const FILTER_LABEL: Record<StockFilter, string | null> = {
  all: null,
  low: 'Sắp hết',
  out: 'Hết hàng',
  negative: 'Tồn âm',
  slow: 'Tồn lâu',
  'no-cost': 'Chưa có giá vốn',
}

/** Bộ lọc đang dùng, ghi ở dòng tiêu đề của file: "Lọc: Sắp hết, danh mục Chuột, tìm "G304"". */
async function scopeOf(payload: Payload, q: StockQuery): Promise<string | undefined> {
  const parts: string[] = []
  const label = FILTER_LABEL[q.filter]
  if (label) parts.push(label)
  if (q.categoryId !== undefined) {
    const c = await payload.findByID({ collection: 'categories', id: q.categoryId, depth: 0, overrideAccess: true, disableErrors: true })
    if (c) parts.push(`danh mục ${c.name}`)
  }
  if (q.q) parts.push(`tìm "${q.q}"`)
  return parts.length ? `Lọc: ${parts.join(', ')}` : undefined
}

/**
 * `GET /api/staff/export/ton-kho?filter=&q=&category=&sort=&dir=` → xlsx (nút "Tải Excel" ở Tồn kho): mọi dòng khớp
 * lọc, cùng thứ tự với màn hình, không phân trang (`page` bị bỏ qua).
 */
export const staffExportStockEndpoint = staffEndpoint({
  path: '/staff/export/ton-kho',
  method: 'get',
  handler: async (req) => {
    const q = parseStockQuery((req.query ?? {}) as Record<string, string | string[] | undefined>)
    const now = new Date()
    const [rows, info, scope] = await Promise.all([loadStockRows(req.payload, q, now), company(req.payload), scopeOf(req.payload, q)])
    const asOf = vnDay(now)
    const wb = stockWorkbook(info.legalName, rows, asOf, scope)
    return new Response((await wb.xlsx.writeBuffer()) as ArrayBuffer, {
      status: 200,
      headers: { 'Content-Type': XLSX, 'Content-Disposition': `attachment; filename="ton-kho_${asOf}.xlsx"` },
    })
  },
})
