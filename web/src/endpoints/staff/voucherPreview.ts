import { notBuilt, parseId, staffEndpoint, staffJson } from './respond'

/** `GET /api/staff/vouchers/:id/preview` → `VoucherPreview` (hộp thoại xác nhận ghi sổ). Thân tạm (T3): task sau thay thân `handler`, giữ tên export, đường dẫn và `staffEndpoint`. */
export const staffVoucherPreviewEndpoint = staffEndpoint({
  path: '/staff/vouchers/:id/preview',
  method: 'get',
  handler: (req) => {
    if (parseId(req.routeParams?.id) === null) return staffJson({ error: 'Id không hợp lệ' }, 400)
    return notBuilt()
  },
})
