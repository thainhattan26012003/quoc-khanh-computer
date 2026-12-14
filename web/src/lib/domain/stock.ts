import type { StockStatus } from './types'

export function getStockStatus(p: { stockQty: number; allowPreorder: boolean }): StockStatus {
  if (p.stockQty > 0) return 'in_stock'
  return p.allowPreorder ? 'preorder' : 'out_of_stock'
}
