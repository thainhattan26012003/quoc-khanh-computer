import type { Endpoint } from 'payload'

import { notBuilt, unauthorized } from './respond'

/** `GET /api/staff/search?q=` → `StaffSearch` (bảng lệnh Ctrl+K). Thân tạm (T3): task sau thay bằng thân thật, giữ tên export và đường dẫn. */
export const staffSearchEndpoint: Endpoint = {
  path: '/staff/search',
  method: 'get',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    return notBuilt()
  },
}
