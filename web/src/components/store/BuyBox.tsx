'use client'

import { ShoppingCartSimple } from '@phosphor-icons/react/dist/ssr'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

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
  stockStatus: StockStatus
  /** Product path, e.g. /san-pham/abc */
  path: string
  /** NEXT_PUBLIC_SITE_URL when configured; otherwise the browser origin is used. */
  siteUrl: string | null
}

export function BuyBox({ id, name, price, stockStatus, path, siteUrl }: Props) {
  const cart = useCart()
  const [origin, setOrigin] = useState(siteUrl ?? '')
  useEffect(() => {
    if (!siteUrl) setOrigin(window.location.origin)
  }, [siteUrl])

  const out = stockStatus === 'out_of_stock'
  const label = out ? 'Hết hàng' : stockStatus === 'preorder' ? 'Đặt trước' : 'Thêm vào giỏ'
  const text = buildZaloProductText({ name, price, url: `${origin}${path}` })

  const add = () => {
    cart.add(id, 1)
    toast(`Đã thêm ${name}`, { action: { label: 'Xem giỏ', onClick: openCart } })
  }

  const buttons = (
    <>
      <button type="button" className={styles.add} disabled={out} onClick={add}>
        <ShoppingCartSimple size={20} aria-hidden="true" />
        <span>{label}</span>
      </button>
      <ZaloButton variant="secondary" text={text} />
    </>
  )

  return (
    <>
      <div className={styles.actions}>{buttons}</div>
      <div className={styles.sticky}>{buttons}</div>
    </>
  )
}
