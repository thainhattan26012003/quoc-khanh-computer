import type { Endpoint } from 'payload'

import { notBuilt, unauthorized } from './respond'

/** `GET /api/staff/export/so-kho?from=&to=&product=&reason=&code=&cancelled=` → xlsx (nút "Tải Excel" ở Sổ kho). Thân tạm (T3): task sau thay bằng thân thật, giữ tên export và đường dẫn. */
export const staffExportLedgerEndpoint: Endpoint = {
  path: '/staff/export/so-kho',
  method: 'get',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    return notBuilt()
  },
}
