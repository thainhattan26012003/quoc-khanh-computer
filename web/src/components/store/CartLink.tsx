'use client'

import { ShoppingCartSimple } from '@phosphor-icons/react/dist/ssr'
import { useEffect, useRef, useState } from 'react'

import { openCart } from './cartEvent'
import { useCart } from './CartProvider'
import styles from './CartLink.module.css'

/** Cart icon with a count badge. The badge slot is always reserved, so updating after mount never shifts layout. */
export function CartBadge({ className }: { className?: string }) {
  const { count, hydrated } = useCart()
  const shown = hydrated && count > 0
  const [bump, setBump] = useState(false)
  const prev = useRef(0)
  useEffect(() => {
    if (hydrated && count !== prev.current && prev.current !== 0 && count > 0) {
      setBump(true)
      const t = setTimeout(() => setBump(false), 250)
      prev.current = count
      return () => clearTimeout(t)
    }
    prev.current = count
  }, [count, hydrated])
  return (
    <span className={`${styles.iconWrap} ${className ?? ''}`}>
      <ShoppingCartSimple size={24} aria-hidden="true" />
      <span className={`${styles.badge} ${shown ? styles.badgeOn : ''} ${bump ? styles.bump : ''}`} aria-hidden="true">
        {shown ? (count > 99 ? '99+' : count) : ''}
      </span>
    </span>
  )
}

export function CartCountText() {
  const { count, hydrated } = useCart()
  return <span className="sr-only">{hydrated && count > 0 ? `, ${count} sản phẩm` : ''}</span>
}

/** Opens the cart drawer; /gio-hang stays reachable as a full page for deep links. */
export function CartLink() {
  return (
    <button type="button" className={styles.link} aria-haspopup="dialog" data-cart-target onClick={openCart}>
      <CartBadge />
      <span className="sr-only">Giỏ hàng</span>
      <CartCountText />
    </button>
  )
}
