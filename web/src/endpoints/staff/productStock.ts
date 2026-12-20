import type { Endpoint } from 'payload'

import { notBuilt, parseId, staffJson, unauthorized } from './respond'

/** `GET /api/staff/products/:id/stock` → `ProductStock` (khối "Tồn kho" trong form sản phẩm). Thân tạm (T3): task sau thay bằng thân thật, giữ tên export và đường dẫn. */
export const staffProductStockEndpoint: Endpoint = {
  path: '/staff/products/:id/stock',
  method: 'get',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    if (parseId(req.routeParams?.id) === null) return staffJson({ error: 'Id không hợp lệ' }, 400)
    return notBuilt()
  },
}
