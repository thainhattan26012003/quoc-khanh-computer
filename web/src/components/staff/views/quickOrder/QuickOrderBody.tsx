import { getSearchItems } from '@/lib/data/products'
import type { StaffCtx } from '@/lib/staff/view'

import { QuickOrder, type StockInfo } from './QuickOrder'

/** Dữ liệu của Tạo đơn nhanh: chỉ mục tìm kiếm (có cache) và tồn hiện tại (đọc trực tiếp, theo quyền của nhân viên). */
export async function QuickOrderBody({ ctx }: { ctx: StaffCtx }) {
  const items = await getSearchItems()
  const products = await ctx.payload.find({
    collection: 'products',
    pagination: false,
    depth: 0,
    user: ctx.user,
    overrideAccess: false,
    select: { stockQty: true, allowPreorder: true },
  })
  const stock: Record<string, StockInfo> = {}
  for (const p of products.docs) stock[String(p.id)] = { stockQty: p.stockQty ?? 0, allowPreorder: Boolean(p.allowPreorder) }

  return <QuickOrder items={items} stock={stock} />
}
