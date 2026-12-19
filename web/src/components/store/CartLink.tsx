'use client'

import { ShoppingCartSimple } from '@phosphor-icons/react/dist/ssr'
import { useCallback, useEffect, useRef, useState } from 'react'

import { openCart } from './cartEvent'
import { useCart } from './CartProvider'
import styles from './CartLink.module.css'
import { flightsInAir, onCartLanded } from './flyToCart'

const BUMP_MS = 250

/**
 * Cart icon with a count badge. The badge slot is always reserved, so updating after mount never shifts layout. The
 * number bounces when it changes after the cart has loaded (the first item too): when the product image flying to the
 * cart lands, or straight away when nothing is flying (reduced motion, adds without a photo, other pages).
 */
export function CartBadge({ className }: { className?: string }) {
  const { count, hydrated } = useCart()
  const shown = hydrated && count > 0
  const [bump, setBump] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  // null until the cart has loaded: the stored count appearing is not a change.
  const prev = useRef<number | null>(null)
  const waiting = useRef(false)

  const bounce = useCallback(() => {
    setBump(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setBump(false), BUMP_MS)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])

  useEffect(() => {
    if (!hydrated) return
    const before = prev.current
    prev.current = count
    if (before === null || count === before || count === 0) return
    // The add and its flight start in the same click, before this effect runs: wait for the landing.
    if (flightsInAir() > 0) {
      waiting.current = true
      return
    }
    // Deferred like the landing: the count is already on screen, the bounce follows in the next frame.
    const raf = requestAnimationFrame(bounce)
    return () => cancelAnimationFrame(raf)
  }, [count, hydrated, bounce])

  useEffect(
    () =>
      onCartLanded(() => {
        if (!waiting.current) return
        waiting.current = false
        bounce()
      }),
    [bounce],
  )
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
