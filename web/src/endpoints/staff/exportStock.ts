import type { Endpoint } from 'payload'

import { notBuilt, unauthorized } from './respond'

/** `GET /api/staff/export/ton-kho?filter=&q=&category=&sort=&dir=` → xlsx (nút "Tải Excel" ở Tồn kho). Thân tạm (T3): task sau thay bằng thân thật, giữ tên export và đường dẫn. */
export const staffExportStockEndpoint: Endpoint = {
  path: '/staff/export/ton-kho',
  method: 'get',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    return notBuilt()
  },
}
