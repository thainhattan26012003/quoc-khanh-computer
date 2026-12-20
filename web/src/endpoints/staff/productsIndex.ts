import { notBuilt, staffEndpoint } from './respond'

/** `GET /api/staff/products-index` → `{ items: ProductIndexItem[] }`. Thân tạm (T3): task sau thay thân `handler`, giữ tên export, đường dẫn và `staffEndpoint`. */
export const staffProductsIndexEndpoint = staffEndpoint({
  path: '/staff/products-index',
  method: 'get',
  handler: () => notBuilt(),
})
