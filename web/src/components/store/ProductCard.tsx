'use client'

import { ImageSquare, ShoppingCartSimple } from '@phosphor-icons/react/dist/ssr'
import Image from 'next/image'
import Link from 'next/link'
import { toast } from 'sonner'

import { cardBadges } from '@/lib/domain/listingUi'
import { formatVnd } from '@/lib/domain/money'
import type { CardProduct, StockStatus } from '@/lib/domain/types'

import { openCart } from './cartEvent'
import { useCart } from './CartProvider'
import styles from './ProductCard.module.css'

const STOCK: Record<StockStatus, { label: string; cls: string }> = {
  in_stock: { label: 'Còn hàng', cls: styles.inStock },
  preorder: { label: 'Đặt trước', cls: styles.preorder },
  out_of_stock: { label: 'Hết hàng', cls: styles.out },
}

export function ProductCard({ p, priority = false }: { p: CardProduct; priority?: boolean }) {
  const cart = useCart()
  const badges = cardBadges(p)
  const stock = STOCK[p.stockStatus]
  const canAdd = p.stockStatus !== 'out_of_stock'
  const compare = p.price !== null && p.compareAtPrice !== null && p.compareAtPrice > p.price ? p.compareAtPrice : null

  const add = () => {
    cart.add(p.id)
    toast(`Đã thêm ${p.name}`, { action: { label: 'Xem giỏ', onClick: openCart } })
  }

  return (
    <article className={styles.card} data-testid="product-card" data-brand={p.brand} data-price={p.price === null ? 'null' : p.price}>
      <div className={styles.media}>
        {p.image ? (
          <Image className={styles.img} src={p.image} alt="" fill sizes="(min-width: 1024px) 240px, 50vw" priority={priority} />
        ) : (
          <span className={styles.placeholder} aria-hidden="true">
            <ImageSquare size={40} weight="light" />
          </span>
        )}
        {badges.length > 0 ? (
          <ul className={styles.badges}>
            {badges.map((b) => (
              <li key={b} className={`${styles.badge} ${b === 'Hot' ? styles.hot : b === 'Mới' ? styles.new : ''}`}>
                {b}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <div className={styles.body}>
        <h3 className={styles.name} data-testid="product-name">
          <Link className={styles.link} href={`/san-pham/${p.slug}`}>
            {p.name}
          </Link>
        </h3>
        <p className={styles.specs}>{p.shortSpecs}</p>
        <div className={styles.priceRow}>
          {p.price === null ? (
            <span className={styles.contact}>Liên hệ báo giá</span>
          ) : (
            <>
              <span className={`${styles.price} ${compare !== null ? styles.onSale : ''}`}>{formatVnd(p.price)}</span>
              {compare !== null ? <s className={styles.compare}>{formatVnd(compare)}</s> : null}
            </>
          )}
        </div>
        <div className={styles.foot}>
          <span className={`${styles.stock} ${stock.cls}`}>
            <span className={styles.dot} aria-hidden="true" />
            {stock.label}
          </span>
          <button type="button" className={styles.add} aria-label={`Thêm ${p.name} vào giỏ`} disabled={!canAdd} onClick={add}>
            <ShoppingCartSimple size={20} aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  )
}
