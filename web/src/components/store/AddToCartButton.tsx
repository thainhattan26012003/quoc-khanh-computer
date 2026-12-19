'use client'

import { ShoppingCartSimple } from '@phosphor-icons/react/dist/ssr'
import { toast } from 'sonner'

import { buyLabel } from '@/lib/domain/stock'
import type { StockStatus } from '@/lib/domain/types'

import { openCart } from './cartEvent'
import { useCart } from './CartProvider'

/** Same label rule as the product page: "Thêm vào giỏ", "Đặt trước", or disabled "Hết hàng". */
export function AddToCartButton({ id, name, className, stockStatus }: { id: string; name: string; className?: string; stockStatus: StockStatus }) {
  const cart = useCart()
  return (
    <button
      type="button"
      className={className}
      disabled={stockStatus === 'out_of_stock'}
      onClick={() => {
        cart.add(id)
        toast(`Đã thêm ${name}`, { action: { label: 'Xem giỏ', onClick: openCart } })
      }}
    >
      <ShoppingCartSimple size={18} aria-hidden="true" />
      {buyLabel(stockStatus)}
    </button>
  )
}
