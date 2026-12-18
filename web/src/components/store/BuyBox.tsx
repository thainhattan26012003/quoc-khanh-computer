'use client'

import { ImageSquare, ShoppingCartSimple } from '@phosphor-icons/react/dist/ssr'
import Image from 'next/image'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { toast } from 'sonner'

import { formatVnd } from '@/lib/domain/money'
import type { StockStatus } from '@/lib/domain/types'
import { buildZaloProductText } from '@/lib/domain/zaloText'

import styles from './BuyBox.module.css'
import { openCart } from './cartEvent'
import { useCart } from './CartProvider'
import { ZaloButton } from './ZaloButton'

type Props = {
  id: string
  name: string
  price: number | null
  /** The price is a reduced one: the desktop bar shows it in the sale colour, like the price box. */
  onSale: boolean
  stockStatus: StockStatus
  /** First product photo, for the desktop bar; null when the product has none. */
  image: string | null
  /** Product path, e.g. /san-pham/abc */
  path: string
  /** NEXT_PUBLIC_SITE_URL when configured; otherwise the browser origin is used. */
  siteUrl: string | null
}

/**
 * True once the element has scrolled out above the viewport. Checked on every scroll and on mount (the page may open
 * already scrolled) rather than with an IntersectionObserver, which can miss a jump that carries the page past it.
 * A hidden element (the phone layout) has an empty box, so it never counts as scrolled past.
 */
function useScrolledPast(ref: RefObject<HTMLElement | null>): boolean {
  const [past, setPast] = useState(false)
  useEffect(() => {
    const sync = () => setPast((ref.current?.getBoundingClientRect().bottom ?? 0) < 0)
    sync()
    window.addEventListener('scroll', sync, { passive: true })
    window.addEventListener('resize', sync)
    return () => {
      window.removeEventListener('scroll', sync)
      window.removeEventListener('resize', sync)
    }
  }, [ref])
  return past
}

export function BuyBox({ id, name, price, onSale, stockStatus, image, path, siteUrl }: Props) {
  const cart = useCart()
  const [origin, setOrigin] = useState(siteUrl ?? '')
  useEffect(() => {
    if (!siteUrl) setOrigin(window.location.origin)
  }, [siteUrl])
  const actions = useRef<HTMLDivElement>(null)
  const pinned = useScrolledPast(actions)

  const out = stockStatus === 'out_of_stock'
  const label = out ? 'Hết hàng' : stockStatus === 'preorder' ? 'Đặt trước' : 'Thêm vào giỏ'
  const text = buildZaloProductText({ name, price, url: `${origin}${path}` })

  const add = () => {
    cart.add(id, 1)
    toast(`Đã thêm ${name}`, { action: { label: 'Xem giỏ', onClick: openCart } })
  }

  const addButton = (tabIndex?: number) => (
    <button type="button" className={styles.add} disabled={out} onClick={add} tabIndex={tabIndex}>
      <ShoppingCartSimple size={20} aria-hidden="true" />
      <span>{label}</span>
    </button>
  )
  const buttons = (
    <>
      {addButton()}
      <ZaloButton variant="secondary" text={text} />
    </>
  )

  return (
    <>
      <div ref={actions} className={styles.actions}>
        {buttons}
      </div>
      <div className={styles.sticky}>{buttons}</div>
      {/* Desktop only: once the buttons above have scrolled away, a bar with the essentials slides up from the bottom. */}
      <div className={`${styles.bar} ${pinned ? styles.pinned : ''}`} data-testid="sticky-buy" aria-hidden={pinned ? undefined : true}>
        <div className={styles.barInner}>
          <span className={styles.barThumb}>
            {image ? <Image src={image} alt="" fill sizes="52px" /> : <ImageSquare size={24} weight="light" aria-hidden="true" />}
          </span>
          <p className={styles.barText}>
            <span className={styles.barName}>{name}</span>
            <span className={`${styles.barPrice} ${onSale ? styles.sale : ''}`}>{price === null ? 'Liên hệ báo giá' : formatVnd(price)}</span>
          </p>
          {addButton(pinned ? undefined : -1)}
        </div>
      </div>
    </>
  )
}
