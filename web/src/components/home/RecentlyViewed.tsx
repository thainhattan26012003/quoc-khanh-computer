'use client'

import { ImageSquare } from '@phosphor-icons/react/dist/ssr'
import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useState } from 'react'

import { useLocalIds } from '@/components/store/useLocalIds'
import type { CartItemData } from '@/lib/checkout'
import { formatVnd } from '@/lib/domain/money'

import styles from './RecentlyViewed.module.css'

const SHOWN = 4

/**
 * "Bạn vừa xem" (effect 14): the products this browser opened last (qk-recent, written by RecordView), newest first.
 * Nothing renders until there is something to show: no list, storage blocked, a failed read or only removed products.
 */
export function RecentlyViewed() {
  const [ids, setIds] = useLocalIds('qk-recent')
  const key = ids.join(',')
  const [items, setItems] = useState<CartItemData[]>([])

  useEffect(() => {
    if (!key) return
    const ctrl = new AbortController()
    fetch(`/cart-items.json?ids=${encodeURIComponent(key)}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? (r.json() as Promise<{ items: CartItemData[] }>) : null))
      .then((body) => body && setItems(body.items))
      // Aborted or offline: the section just stays as it was (hidden on a first visit).
      .catch(() => {})
    return () => ctrl.abort()
  }, [key])

  // The route answers in id order; the list's own order (newest first) is what counts.
  const byId = new Map(items.map((p) => [p.id, p]))
  const shown = ids.flatMap((id) => byId.get(id) ?? []).slice(0, SHOWN)
  if (shown.length === 0) return null

  return (
    <section id="home-recent" className={styles.section} aria-labelledby="home-recent-h">
      <div className={styles.head}>
        <h2 id="home-recent-h" className={styles.h2}>
          Bạn vừa xem
        </h2>
        <button type="button" className={styles.clear} onClick={() => setIds([])}>
          Xóa danh sách
        </button>
      </div>
      <ul className={styles.list}>
        {shown.map((p) => (
          <li key={p.id}>
            <Link className={styles.mini} href={`/san-pham/${p.slug}`}>
              <span className={styles.pic}>
                {p.image ? <Image className={styles.img} src={p.image} alt="" fill sizes="64px" /> : <ImageSquare size={28} weight="light" aria-hidden="true" />}
              </span>
              <span className={styles.text}>
                <span className={styles.name}>{p.name}</span>
                <b className={styles.price}>{p.price === null ? 'Liên hệ báo giá' : formatVnd(p.price)}</b>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
