'use client'

import { ImageSquare } from '@phosphor-icons/react/dist/ssr'
import Image from 'next/image'
import Link from 'next/link'
import { useMemo, useRef } from 'react'

import { useLocalIds } from '@/components/store/useLocalIds'
import { useStoredItems } from '@/components/store/useStoredItems'
import { RECENT_CAP } from '@/lib/domain/localList'
import { formatVnd } from '@/lib/domain/money'

import styles from './RecentlyViewed.module.css'

const SHOWN = 4

/**
 * "Bạn vừa xem" (effect 14): the products this browser opened last (qk-recent, written by RecordView), newest first.
 * Nothing renders until there is something to show: no list, storage blocked, a failed read or only removed products
 * (those are dropped from the stored list).
 */
export function RecentlyViewed() {
  const [stored, setIds] = useLocalIds('qk-recent')
  // RecordView keeps 8; a longer, hand-edited list is read 8 at a time.
  const ids = useMemo(() => stored.slice(0, RECENT_CAP), [stored])
  const items = useStoredItems(ids, setIds)
  const section = useRef<HTMLElement>(null)

  // The list's own order (newest first) is what counts, not the route's.
  const shown = ids.flatMap((id) => items.get(id) ?? []).slice(0, SHOWN)
  if (shown.length === 0) return null

  const clear = () => {
    // The section goes away: hand focus to the heading of the section that moves up into its place (else the one
    // before, else the main content), so the keyboard does not drop to <body>.
    const el = section.current
    const heading = el?.nextElementSibling?.querySelector<HTMLElement>('h2') ?? el?.previousElementSibling?.querySelector<HTMLElement>('h2')
    if (heading) {
      if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1
      heading.focus()
    } else document.getElementById('main')?.focus({ preventScroll: true })
    setIds([])
  }

  return (
    <section ref={section} id="home-recent" className={styles.section} aria-labelledby="home-recent-h">
      <div className={styles.head}>
        <h2 id="home-recent-h" className={styles.h2}>
          Bạn vừa xem
        </h2>
        <button type="button" className={styles.clear} onClick={clear}>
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
