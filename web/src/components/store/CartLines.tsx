'use client'

import { ImageSquare, Minus, Plus, Trash } from '@phosphor-icons/react/dist/ssr'
import Image from 'next/image'
import Link from 'next/link'
import { useEffect } from 'react'

import { MAX_QTY, MIN_QTY } from '@/lib/cart'
import { cartTotals, toSeenPrices, writeSeenPrices, type LineView } from '@/lib/checkout'
import { formatVnd } from '@/lib/domain/money'
import type { StockStatus } from '@/lib/domain/types'

import styles from './Cart.module.css'
import { useCart } from './CartProvider'
import { useCartItems } from './useCartItems'

const STOCK_NOTE: Partial<Record<StockStatus, string>> = { preorder: 'Đặt trước', out_of_stock: 'Hết hàng' }

export const TOTAL_NOTE_CONTACT = 'Tổng chưa gồm sản phẩm báo giá sau và phí ship (nếu có)'
export const TOTAL_NOTE_SHIP = 'Chưa gồm phí ship (nếu có)'

export function Subtotal({ views }: { views: LineView[] }) {
  const t = cartTotals(views)
  return (
    <>
      <p className={styles.subtotal}>
        <span>Tạm tính</span>
        <strong>{formatVnd(t.subtotal)}</strong>
      </p>
      <p className={styles.totalNote}>{t.hasContactForPrice ? TOTAL_NOTE_CONTACT : TOTAL_NOTE_SHIP}</p>
    </>
  )
}

function Thumb({ src }: { src: string | null }) {
  return (
    <span className={styles.thumb} aria-hidden="true">
      {src ? <Image src={src} alt="" fill sizes="64px" className={styles.thumbImg} /> : <ImageSquare size={28} weight="light" />}
    </span>
  )
}

function Line({ v }: { v: LineView }) {
  const cart = useCart()
  const name = v.item?.name ?? 'Sản phẩm'
  if (!v.available || !v.item) {
    return (
      <li className={`${styles.line} ${styles.gone}`}>
        <Thumb src={null} />
        <div className={styles.info}>
          <p className={styles.goneText}>Sản phẩm không còn bán</p>
          <p className={styles.meta}>Dòng này không được tính vào đơn hàng.</p>
        </div>
        <button type="button" className={styles.remove} onClick={() => cart.remove(v.productId)} aria-label="Xóa sản phẩm không còn bán khỏi giỏ">
          <Trash size={20} aria-hidden="true" />
        </button>
      </li>
    )
  }
  const note = STOCK_NOTE[v.item.stockStatus]
  return (
    <li className={styles.line}>
      <Thumb src={v.item.image} />
      <div className={styles.info}>
        <Link className={styles.name} href={`/san-pham/${v.item.slug}`}>
          {name}
        </Link>
        <p className={styles.meta}>
          {v.contactForPrice ? 'Báo giá sau' : formatVnd(v.unitPrice)}
          {note ? <span className={styles.stockNote}> · {note}</span> : null}
        </p>
        <div className={styles.qtyRow}>
          <div className={styles.qty} role="group" aria-label={`Số lượng ${name}`}>
            <button type="button" className={styles.qtyBtn} disabled={v.qty <= MIN_QTY} onClick={() => cart.setQty(v.productId, v.qty - 1)} aria-label={`Giảm số lượng ${name}`}>
              <Minus size={16} aria-hidden="true" />
            </button>
            <output className={styles.qtyNum} aria-live="polite">
              {v.qty}
            </output>
            <button type="button" className={styles.qtyBtn} disabled={v.qty >= MAX_QTY} onClick={() => cart.setQty(v.productId, v.qty + 1)} aria-label={`Tăng số lượng ${name}`}>
              <Plus size={16} aria-hidden="true" />
            </button>
          </div>
          <p className={styles.lineTotal}>{v.contactForPrice ? 'Báo giá sau' : formatVnd(v.lineTotal)}</p>
        </div>
      </div>
      <button type="button" className={styles.remove} onClick={() => cart.remove(v.productId)} aria-label={`Xóa ${name} khỏi giỏ`}>
        <Trash size={20} aria-hidden="true" />
      </button>
    </li>
  )
}

/** One list for the drawer and the /gio-hang page: server-fresh data, quantity controls, subtotal, checkout link. */
export function CartLines({ onNavigate }: { onNavigate?: () => void }) {
  const { status, views, retry } = useCartItems()

  // Remember what the customer saw, so /dat-hang can say "the price changed since you looked".
  useEffect(() => {
    if (status === 'ready' && views.length > 0) writeSeenPrices(toSeenPrices(views))
  }, [status, views])

  if (status === 'loading') {
    return (
      <div className={styles.skeleton} aria-busy="true" aria-live="polite">
        <span className="sr-only">Đang tải giỏ hàng…</span>
        <div className={styles.skelLine} aria-hidden="true" />
        <div className={styles.skelLine} aria-hidden="true" />
      </div>
    )
  }
  if (status === 'error') {
    return (
      <div className={styles.empty} role="alert">
        <p className={styles.emptyTitle}>Chưa tải được giỏ hàng</p>
        <button type="button" className={styles.secondaryBtn} onClick={retry}>
          Thử lại
        </button>
      </div>
    )
  }
  if (views.length === 0) {
    return (
      <div className={styles.empty}>
        <p className={styles.emptyTitle}>Giỏ hàng trống</p>
        <p className={styles.meta}>Thêm sản phẩm để đặt hàng.</p>
        <Link className={styles.secondaryBtn} href="/" onClick={onNavigate}>
          Tiếp tục xem sản phẩm
        </Link>
      </div>
    )
  }
  const canOrder = cartTotals(views).availableCount > 0
  return (
    <>
      <ul className={styles.list}>
        {views.map((v) => (
          <Line key={v.productId} v={v} />
        ))}
      </ul>
      <div className={styles.footer}>
        <Subtotal views={views} />
        {canOrder ? (
          <Link className={styles.primaryBtn} href="/dat-hang" onClick={onNavigate}>
            Đặt hàng
          </Link>
        ) : (
          <button type="button" className={styles.primaryBtn} disabled>
            Đặt hàng
          </button>
        )}
      </div>
    </>
  )
}
