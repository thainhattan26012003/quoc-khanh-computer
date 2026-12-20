import { notBuilt, parseId, staffEndpoint, staffJson } from './respond'

/** `GET /api/staff/products/:id/stock` → `ProductStock` (khối "Tồn kho" trong form sản phẩm). Thân tạm (T3): task sau thay thân `handler`, giữ tên export, đường dẫn và `staffEndpoint`. */
export const staffProductStockEndpoint = staffEndpoint({
  path: '/staff/products/:id/stock',
  method: 'get',
  handler: (req) => {
    if (parseId(req.routeParams?.id) === null) return staffJson({ error: 'Id không hợp lệ' }, 400)
    return notBuilt()
  },
})
