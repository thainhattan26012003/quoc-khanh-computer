import type { Endpoint } from 'payload'

import { notBuilt, parseId, staffJson, unauthorized } from './respond'

/** `GET /api/staff/vouchers/:id/preview` → `VoucherPreview` (hộp thoại xác nhận ghi sổ). Thân tạm (T3): task sau thay bằng thân thật, giữ tên export và đường dẫn. */
export const staffVoucherPreviewEndpoint: Endpoint = {
  path: '/staff/vouchers/:id/preview',
  method: 'get',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    if (parseId(req.routeParams?.id) === null) return staffJson({ error: 'Id không hợp lệ' }, 400)
    return notBuilt()
  },
}
