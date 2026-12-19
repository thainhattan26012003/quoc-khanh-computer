import type { Endpoint } from 'payload'

import { nhapXuatTonWorkbook, theKhoWorkbook } from '@/lib/excel/reportSheets'
import { loadLedger } from '@/lib/inventory/reportData'
import { parsePeriod, stockCard, stockSummary } from '@/lib/inventory/reports'
import { company } from '@/lib/inventory/printData'
import { json } from './shared'

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

const first = (v: unknown) => (Array.isArray(v) ? v[0] : v)
/** Chỉ giữ ký tự an toàn cho tên file trong header. */
const safeName = (s: string) => s.replace(/[^A-Za-z0-9._-]+/g, '-')

function xlsx(buf: ArrayBuffer, filename: string): Response {
  return new Response(buf, {
    status: 200,
    headers: {
      'Content-Type': XLSX,
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  })
}

/**
 * `GET /api/stock-movements/reports/:name?from=&to=[&product=]` → xlsx. `name`: `nhap-xuat-ton`, `the-kho` (cần `product`).
 * Kỳ mặc định là tháng hiện tại (giờ VN). Báo cáo "lãi gộp" và "mua vào" thêm ở Task 9: thêm tên vào REPORTS.
 */
export const reportEndpoint: Endpoint = {
  path: '/reports/:name',
  method: 'get',
  handler: async (req) => {
    if (!req.user) return json({ error: 'unauthorized' }, 401)
    const name = String(req.routeParams?.name ?? '')
    if (name !== 'nhap-xuat-ton' && name !== 'the-kho') return json({ error: 'not_found', message: 'Không có báo cáo này' }, 404)

    const period = parsePeriod(first(req.query?.from), first(req.query?.to), new Date())
    if ('error' in period) return json({ error: 'bad_request', message: period.error }, 400)
    const { from, to } = period
    const legalName = (await company(req.payload)).legalName

    if (name === 'nhap-xuat-ton') {
      const { opening, rows, products } = await loadLedger(req.payload, { from, to })
      const wb = nhapXuatTonWorkbook(legalName, from, to, stockSummary(opening, rows, products))
      return xlsx((await wb.xlsx.writeBuffer()) as ArrayBuffer, `nhap-xuat-ton_${from}_${to}.xlsx`)
    }

    const raw = String(first(req.query?.product) ?? '')
    if (!/^\d{1,9}$/.test(raw)) return json({ error: 'bad_request', message: 'Cần chọn sản phẩm (product)' }, 400)
    const productId = Number(raw)
    const { opening, rows, products } = await loadLedger(req.payload, { from, to, productId })
    const product = products.find((p) => p.id === productId)
    if (!product) return json({ error: 'not_found', message: 'Không tìm thấy sản phẩm' }, 404)
    const open = opening.get(productId) ?? { qty: 0, value: 0 }
    const wb = theKhoWorkbook(legalName, product, from, to, open, stockCard(open, rows))
    return xlsx((await wb.xlsx.writeBuffer()) as ArrayBuffer, `the-kho_${safeName(product.sku)}_${from}_${to}.xlsx`)
  },
}
