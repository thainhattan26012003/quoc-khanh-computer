'use client'

import { ChatCircleDots, MagnifyingGlass, SquaresFour, X } from '@phosphor-icons/react/dist/ssr'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'

import { categoryHref } from '@/lib/categoryPath'
import type { CategoryNode } from '@/lib/data/categories'

import styles from './BottomBar.module.css'
import { openCart } from './cartEvent'
import { CartBadge, CartCountText } from './CartLink'
import { openSearch } from './searchEvent'
import { useStoreSettings } from './StoreSettings'
import { useZalo, ZaloFallback } from './ZaloButton'

export function BottomBar({ tree }: { tree: CategoryNode[] }) {
  const sheet = useRef<HTMLDialogElement>(null)
  const z = useZalo()
  const { zaloGreeting } = useStoreSettings()
  const pathname = usePathname()

  useEffect(() => {
    sheet.current?.close()
  }, [pathname])

  // The product page has its own sticky action bar; two stacked fixed bars would crowd a phone screen.
  if (pathname.startsWith('/san-pham/')) return null

  return (
    <>
      {z.fallbackText ? (
        <div className={styles.fallbackSlot}>
          <ZaloFallback text={z.fallbackText} onClose={z.closeFallback} />
        </div>
      ) : null}
      <nav className={styles.bar} aria-label="Thanh điều hướng dưới">
        <button type="button" className={styles.item} onClick={() => sheet.current?.showModal()}>
          <SquaresFour size={24} aria-hidden="true" />
          <span>Danh mục</span>
        </button>
        <button type="button" className={styles.item} data-search-trigger onClick={openSearch}>
          <MagnifyingGlass size={24} aria-hidden="true" />
          <span>Tìm kiếm</span>
        </button>
        <button
          type="button"
          className={`${styles.item} ${styles.zalo}`}
          disabled={z.disabled}
          title={z.disabled ? 'Chưa cấu hình số Zalo' : undefined}
          onClick={() => z.chat(`${zaloGreeting || 'Chào cửa hàng'}, em cần tư vấn.`)}
        >
          <ChatCircleDots size={24} aria-hidden="true" />
          <span>Zalo</span>
        </button>
        <button type="button" className={styles.item} aria-haspopup="dialog" data-cart-target onClick={openCart}>
          <CartBadge />
          <span>Giỏ hàng</span>
          <CartCountText />
        </button>
      </nav>
      <dialog
        ref={sheet}
        className={styles.sheet}
        aria-labelledby="sheet-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) sheet.current?.close()
        }}
      >
        <div className={styles.sheetHead}>
          <h2 id="sheet-title" className={styles.sheetTitle}>
            Danh mục sản phẩm
          </h2>
          <button type="button" className={styles.close} onClick={() => sheet.current?.close()} aria-label="Đóng danh mục">
            <X size={24} aria-hidden="true" />
          </button>
        </div>
        <ul className={styles.sheetList}>
          {tree.map((top) => (
            <li key={top.id}>
              <Link className={styles.topLink} href={categoryHref(top, tree)}>
                {top.name}
              </Link>
              {top.children.length > 0 ? (
                <ul className={styles.subList}>
                  {top.children.map((c) => (
                    <li key={c.id}>
                      <Link className={styles.subLink} href={categoryHref(c, tree)}>
                        {c.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      </dialog>
    </>
  )
}
