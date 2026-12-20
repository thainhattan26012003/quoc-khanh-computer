import type { Endpoint } from 'payload'

import { notBuilt, unauthorized } from './respond'

/** `GET /api/staff/products-index` → `{ items: ProductIndexItem[] }`. Thân tạm (T3): task sau thay bằng thân thật, giữ tên export và đường dẫn. */
export const staffProductsIndexEndpoint: Endpoint = {
  path: '/staff/products-index',
  method: 'get',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    return notBuilt()
  },
}
