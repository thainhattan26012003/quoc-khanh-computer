import type { Endpoint } from 'payload'

import { notBuilt, parseId, staffJson, unauthorized } from './respond'

/** `GET /api/staff/suppliers/:id/summary` → `SupplierSummary` (khối "Mua hàng" trong form nhà cung cấp). Thân tạm (T3): task sau thay bằng thân thật, giữ tên export và đường dẫn. */
export const staffSupplierSummaryEndpoint: Endpoint = {
  path: '/staff/suppliers/:id/summary',
  method: 'get',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    if (parseId(req.routeParams?.id) === null) return staffJson({ error: 'Id không hợp lệ' }, 400)
    return notBuilt()
  },
}
