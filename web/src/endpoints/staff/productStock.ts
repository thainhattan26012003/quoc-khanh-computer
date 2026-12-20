import { loadProductStock } from '@/lib/staff/productStock'

import { notFound, parseId, staffEndpoint, staffJson } from './respond'

/** `GET /api/staff/products/:id/stock` → `ProductStock` (khối "Tồn kho" trong form sản phẩm). */
export const staffProductStockEndpoint = staffEndpoint({
  path: '/staff/products/:id/stock',
  method: 'get',
  handler: async (req) => {
    const id = parseId(req.routeParams?.id)
    if (id === null) return staffJson({ error: 'Id không hợp lệ' }, 400)
    const stock = await loadProductStock(req.payload, id, new Date())
    return stock ? staffJson(stock) : notFound('Không tìm thấy sản phẩm')
  },
})
