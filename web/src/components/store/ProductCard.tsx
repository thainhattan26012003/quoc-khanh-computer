'use client'

import { Check, ShoppingCartSimple } from '@phosphor-icons/react/dist/ssr'
import { getImageProps } from 'next/image'
import Link from 'next/link'
import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent, type RefObject } from 'react'
import { toast } from 'sonner'

import { savingOf } from '@/lib/domain/effects'
import { cardBadges } from '@/lib/domain/listingUi'
import { toggleCapped } from '@/lib/domain/localList'
import { formatVnd } from '@/lib/domain/money'
import type { CardProduct, StockStatus } from '@/lib/domain/types'
import { buildZaloProductText } from '@/lib/domain/zaloText'

import { openCart } from './cartEvent'
import { useCart } from './CartProvider'
import { flyToCart } from './flyToCart'
import styles from './ProductCard.module.css'
import { SaleEndsNote } from './SaleEndsNote'
import { Stage } from './Stage'
import { useLocalIds } from './useLocalIds'
import { ZaloButton } from './ZaloButton'

const STOCK: Record<StockStatus, { label: string; cls: string }> = {
  in_stock: { label: 'Còn hàng', cls: styles.inStock },
  preorder: { label: 'Đặt trước', cls: styles.preorder },
  out_of_stock: { label: 'Hết hàng', cls: styles.out },
}

const SIZES = '(min-width: 1024px) 240px, 50vw'
// The big deal card's photo: about half the content width in the deals grid on wide screens, capped by its height below.
const BIG_SIZES = '(min-width: 1100px) 460px, 260px'
const COMPARE_CAP = 3
const DONE_MS = 1400

/** Warms the browser cache with the same srcset candidate the card's <Image> will pick. */
function preload(src: string, sizes: string) {
  const { props } = getImageProps({ src, alt: '', fill: true, sizes })
  const img = new Image()
  if (props.sizes) img.sizes = props.sizes
  if (props.srcSet) img.srcset = props.srcSet
  img.src = props.src
}

/** Mouse moving across the photo picks one of the product's images by horizontal position; leaving the card resets. */
function useImageScrub(images: string[], media: RefObject<HTMLDivElement | null>, sizes: string) {
  const preloaded = useRef(false)
  const [index, setIndex] = useState(0)
  if (images.length < 2) return { index: 0, handlers: {} }

  const handlers = {
    onPointerEnter(e: PointerEvent) {
      if (e.pointerType !== 'mouse' || preloaded.current) return
      preloaded.current = true
      images.slice(1).forEach((src) => preload(src, sizes))
    },
    onPointerMove(e: PointerEvent) {
      const el = media.current
      if (e.pointerType !== 'mouse' || !el) return
      const r = el.getBoundingClientRect()
      if (e.clientY > r.bottom) return
      const i = Math.floor(((e.clientX - r.left) / r.width) * images.length)
      setIndex(Math.min(images.length - 1, Math.max(0, i)))
    },
    onPointerLeave() {
      setIndex(0)
    },
  }
  return { index: Math.min(index, images.length - 1), handlers }
}

function CompareToggle({ id, name }: { id: string; name: string }) {
  const [ids, setIds] = useLocalIds('qk-compare')
  return (
    <label className={styles.cmp}>
      <input
        type="checkbox"
        checked={ids.includes(id)}
        onChange={() => {
          const next = toggleCapped(ids, id, COMPARE_CAP)
          if (next.refused) toast('Chỉ so sánh được tối đa 3 sản phẩm một lúc.')
          else setIds(next.list)
        }}
      />
      So sánh<span className="sr-only"> {name}</span>
    </label>
  )
}

const noSubscribe = () => () => {}

/** Site origin for links sent through Zalo: NEXT_PUBLIC_SITE_URL when set, else the browser's origin. */
function useOrigin(): string {
  return useSyncExternalStore(
    noSubscribe,
    () => process.env.NEXT_PUBLIC_SITE_URL || window.location.origin,
    () => process.env.NEXT_PUBLIC_SITE_URL || '',
  )
}

type Stock = (typeof STOCK)[StockStatus]

/** The big deal card's lower half: saving chip, stock, sale end date, a full "Thêm vào giỏ" button and Zalo. */
function BigExtras({ p, saving, stock, canAdd, done, onAdd }: { p: CardProduct; saving: number; stock: Stock; canAdd: boolean; done: boolean; onAdd: () => void }) {
  const origin = useOrigin()
  const zaloText = buildZaloProductText({ name: p.name, price: p.price, url: `${origin}/san-pham/${p.slug}` })
  return (
    <>
      <div className={styles.bigMeta}>
        {saving > 0 ? <span className={styles.saveChip}>Tiết kiệm {formatVnd(saving)}</span> : null}
        <span className={`${styles.stock} ${stock.cls}`}>
          <span className={styles.dot} aria-hidden="true" />
          {stock.label}
        </span>
      </div>
      <SaleEndsNote iso={p.saleEndsAt} />
      <div className={styles.bigActions}>
        <button type="button" className={styles.buy} data-done={done ? 'true' : undefined} disabled={!canAdd} onClick={onAdd}>
          {done ? <Check size={20} weight="bold" aria-hidden="true" /> : <ShoppingCartSimple size={20} aria-hidden="true" />}
          {p.stockStatus === 'preorder' ? 'Đặt trước' : 'Thêm vào giỏ'}
          <span className="sr-only"> {p.name}</span>
        </button>
        <ZaloButton variant="secondary" text={zaloText} />
      </div>
    </>
  )
}

export function ProductCard({ p, priority = false, variant = 'grid' }: { p: CardProduct; priority?: boolean; variant?: 'grid' | 'big' }) {
  const big = variant === 'big'
  const sizes = big ? BIG_SIZES : SIZES
  const cart = useCart()
  const badges = cardBadges(p)
  const stock = STOCK[p.stockStatus]
  const canAdd = p.stockStatus !== 'out_of_stock'
  const saving = savingOf(p)
  const warranty = p.warrantyMonths ? `Bảo hành ${p.warrantyMonths} tháng` : null
  // A spec-table "Bảo hành" row would repeat the warranty chip.
  const peek = warranty ? [warranty, ...p.peek.filter((t) => !/^bảo hành/i.test(t))] : p.peek
  const media = useRef<HTMLDivElement>(null)
  const scrub = useImageScrub(p.images, media, sizes)
  const [done, setDone] = useState(false)
  const doneTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(doneTimer.current), [])

  const add = () => {
    cart.add(p.id)
    toast(`Đã thêm ${p.name}`, { action: { label: 'Xem giỏ', onClick: openCart } })
    setDone(true)
    clearTimeout(doneTimer.current)
    doneTimer.current = setTimeout(() => setDone(false), DONE_MS)
    const img = media.current?.querySelector('img')
    if (img) flyToCart(img)
  }

  return (
    <article
      className={big ? `${styles.card} ${styles.big} stageLiftOnHover` : `${styles.card} stageLiftOnHover`}
      data-testid="product-card"
      data-variant={variant}
      data-brand={p.brand}
      data-price={p.price === null ? 'null' : p.price}
      {...scrub.handlers}
    >
      <div className={styles.media} ref={media} data-media>
        <Stage
          src={p.images[scrub.index] ?? p.image}
          alt=""
          sizes={sizes}
          priority={priority}
          tint={big ? 3 : undefined}
          className={big ? styles.bigStage : undefined}
        >
          {badges.length > 0 ? (
            <ul className={styles.badges}>
              {badges.map((b) => (
                <li
                  key={b}
                  className={`${styles.badge} ${b === 'Hot' ? styles.hot : b === 'Mới' ? styles.new : styles.sale}`}
                >
                  {b}
                </li>
              ))}
            </ul>
          ) : null}
          {p.images.length > 1 ? (
            <span className={styles.dots} data-dots aria-hidden="true">
              {p.images.map((_, i) => (
                <span key={i} className={i === scrub.index ? styles.dotOn : undefined} />
              ))}
            </span>
          ) : null}
          <CompareToggle id={p.id} name={p.name} />
          {!big && peek.length > 0 ? (
            <p className={styles.peek} data-peek>
              {peek.map((t, i) => (
                <span key={i} className={i === 0 && warranty ? styles.warranty : undefined}>
                  {t}
                </span>
              ))}
            </p>
          ) : null}
        </Stage>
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
              <span className={`${styles.price} ${saving > 0 ? styles.onSale : ''}`}>
                {formatVnd(p.price)}
              </span>
              {saving > 0 ? (
                <s className={styles.compare}>{formatVnd(p.compareAtPrice as number)}</s>
              ) : null}
            </>
          )}
        </div>
        {big ? (
          <BigExtras p={p} saving={saving} stock={stock} canAdd={canAdd} done={done} onAdd={add} />
        ) : (
          <>
            {saving > 0 ? <p className={styles.save}>Tiết kiệm {formatVnd(saving)}</p> : null}
            <div className={styles.foot}>
              <span className={`${styles.stock} ${stock.cls}`}>
                <span className={styles.dot} aria-hidden="true" />
                {stock.label}
              </span>
              <button
                type="button"
                className={styles.add}
                data-done={done ? 'true' : undefined}
                aria-label={`Thêm ${p.name} vào giỏ`}
                disabled={!canAdd}
                onClick={add}
              >
                {done ? (
                  <Check size={20} weight="bold" aria-hidden="true" />
                ) : (
                  <ShoppingCartSimple size={20} aria-hidden="true" />
                )}
              </button>
            </div>
          </>
        )}
      </div>
    </article>
  )
}
