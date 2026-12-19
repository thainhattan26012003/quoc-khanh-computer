import type { Endpoint } from 'payload'

import { bangKeMuaVaoWorkbook, laiGopWorkbook, nhapXuatTonWorkbook, theKhoWorkbook } from '@/lib/excel/reportSheets'
import { loadLedger, loadLosses, loadSaleLines, purchaseInvoices } from '@/lib/inventory/reportData'
import { grossProfit, parsePeriod, profitGroupOf, saleWarnings, stockCard, stockSummary } from '@/lib/inventory/reports'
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
 * `GET /api/stock-movements/reports/:name?from=&to=[&product=]` → xlsx. `name`: `nhap-xuat-ton`, `the-kho` (cần `product`),
 * `lai-gop` (`group` = day | month | product | category, mặc định day), `bang-ke-mua-vao`. Kỳ mặc định là tháng hiện tại (giờ VN).
 */
export const reportEndpoint: Endpoint = {
  path: '/reports/:name',
  method: 'get',
  handler: async (req) => {
    if (!req.user) return json({ error: 'unauthorized' }, 401)
    const name = String(req.routeParams?.name ?? '')
    if (!['nhap-xuat-ton', 'the-kho', 'lai-gop', 'bang-ke-mua-vao'].includes(name)) return json({ error: 'not_found', message: 'Không có báo cáo này' }, 404)

    const period = parsePeriod(first(req.query?.from), first(req.query?.to), new Date())
    if ('error' in period) return json({ error: 'bad_request', message: period.error }, 400)
    const { from, to } = period
    const legalName = (await company(req.payload)).legalName

    if (name === 'lai-gop') {
      const rawGroup = first(req.query?.group)
      const group = profitGroupOf(rawGroup)
      if (!group) return json({ error: 'bad_request', message: 'group phải là day, month, product hoặc category' }, 400)
      const [sales, losses] = await Promise.all([loadSaleLines(req.payload, { from, to }), loadLosses(req.payload, { from, to })])
      const wb = laiGopWorkbook(legalName, from, to, group, grossProfit(sales.lines, losses, group), saleWarnings(sales))
      return xlsx((await wb.xlsx.writeBuffer()) as ArrayBuffer, `lai-gop_${group}_${from}_${to}.xlsx`)
    }

    if (name === 'bang-ke-mua-vao') {
      const wb = bangKeMuaVaoWorkbook(legalName, from, to, await purchaseInvoices(req.payload, { from, to }))
      return xlsx((await wb.xlsx.writeBuffer()) as ArrayBuffer, `bang-ke-mua-vao_${from}_${to}.xlsx`)
    }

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
