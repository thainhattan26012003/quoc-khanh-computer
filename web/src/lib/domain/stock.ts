import type { StockStatus } from './types'

export function getStockStatus(p: { stockQty: number; allowPreorder: boolean }): StockStatus {
  if (p.stockQty > 0) return 'in_stock'
  return p.allowPreorder ? 'preorder' : 'out_of_stock'
}

/** The stock line a shopper sees: three states, never a count. */
export const STOCK_LABEL: Record<StockStatus, string> = {
  in_stock: 'Còn hàng',
  preorder: 'Đặt trước',
  out_of_stock: 'Hết hàng',
}

/** Text of every add-to-cart button; out of stock the button is disabled and says so. */
export function buyLabel(status: StockStatus): string {
  return status === 'out_of_stock' ? 'Hết hàng' : status === 'preorder' ? 'Đặt trước' : 'Thêm vào giỏ'
}
