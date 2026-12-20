import { notBuilt, parseId, staffEndpoint, staffJson } from './respond'

/** `GET /api/staff/suppliers/:id/summary` → `SupplierSummary` (khối "Mua hàng" trong form nhà cung cấp). Thân tạm (T3): task sau thay thân `handler`, giữ tên export, đường dẫn và `staffEndpoint`. */
export const staffSupplierSummaryEndpoint = staffEndpoint({
  path: '/staff/suppliers/:id/summary',
  method: 'get',
  handler: (req) => {
    if (parseId(req.routeParams?.id) === null) return staffJson({ error: 'Id không hợp lệ' }, 400)
    return notBuilt()
  },
})
