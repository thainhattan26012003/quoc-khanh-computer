'use client'

import { ShoppingCartSimple } from '@phosphor-icons/react/dist/ssr'
import { toast } from 'sonner'

import { openCart } from './cartEvent'
import { useCart } from './CartProvider'

export function AddToCartButton({ id, name, className, disabled }: { id: string; name: string; className?: string; disabled?: boolean }) {
  const cart = useCart()
  return (
    <button
      type="button"
      className={className}
      disabled={disabled}
      onClick={() => {
        cart.add(id)
        toast(`Đã thêm ${name}`, { action: { label: 'Xem giỏ', onClick: openCart } })
      }}
    >
      <ShoppingCartSimple size={18} aria-hidden="true" />
      {disabled ? 'Hết hàng' : 'Thêm vào giỏ'}
    </button>
  )
}
