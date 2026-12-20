import { previewVoucher } from '@/lib/staff/voucherPreview'

import { notFound, parseId, staffEndpoint, staffJson } from './respond'

/** `GET /api/staff/vouchers/:id/preview` → `VoucherPreview` (hộp thoại xác nhận ghi sổ). */
export const staffVoucherPreviewEndpoint = staffEndpoint({
  path: '/staff/vouchers/:id/preview',
  method: 'get',
  handler: async (req) => {
    const id = parseId(req.routeParams?.id)
    if (id === null) return staffJson({ error: 'Id không hợp lệ' }, 400)
    const preview = await previewVoucher(req, id)
    return preview ? staffJson(preview) : notFound('Không tìm thấy phiếu')
  },
})
