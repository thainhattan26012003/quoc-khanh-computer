import { loadProductIndex } from '@/lib/staff/productIndex'

import { staffEndpoint, staffJson } from './respond'

/** `GET /api/staff/products-index` → `{ items: ProductIndexItem[] }`: cả danh mục cho ô gõ tìm sản phẩm (có giá vốn, chỉ cho người đã đăng nhập). */
export const staffProductsIndexEndpoint = staffEndpoint({
  path: '/staff/products-index',
  method: 'get',
  handler: async (req) => staffJson({ items: await loadProductIndex(req.payload) }),
})
