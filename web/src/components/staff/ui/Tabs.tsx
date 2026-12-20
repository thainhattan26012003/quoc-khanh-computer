'use client'

import Link from 'next/link'
import { useLayoutEffect, useRef } from 'react'

import { qty } from './fmt'
import styles from './Tabs.module.css'

export type TabItem = { key: string; label: string; href: string; count?: number }

/**
 * Tab là liên kết thật (đổi URL, chạy không cần JS). Phần client duy nhất là vạch chỉ: nó trượt sang tab mới bằng
 * `transform` (H4) khi bấm chuột; lần đầu, khi đổi bằng bàn phím hay khi cần giảm chuyển động thì đặt thẳng.
 */
export function Tabs({ items, active, label }: { items: TabItem[]; active: string; label: string }) {
  const list = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLSpanElement>(null)
  const animateNext = useRef(false)

  useLayoutEffect(() => {
    const place = (animate: boolean) => {
      const l = list.current
      const cur = l?.querySelector<HTMLElement>('[aria-current="page"]')
      const b = bar.current
      if (!l || !b) return
      if (!cur) {
        delete l.dataset.ready
        b.style.opacity = '0'
        return
      }
      l.dataset.ready = ''
      b.style.transition = animate ? '' : 'none'
      b.style.opacity = '1'
      b.style.transform = `translateX(${cur.offsetLeft}px) scaleX(${cur.offsetWidth})`
      if (!animate) {
        void b.offsetWidth
        b.style.transition = ''
      }
    }
    place(animateNext.current)
    animateNext.current = false
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => place(false))
    if (list.current) ro?.observe(list.current)
    return () => ro?.disconnect()
  }, [active, items])

  return (
    <nav aria-label={label} className={styles.nav}>
      <div ref={list} className={styles.list}>
        {items.map((it) => (
          <Link
            key={it.key}
            href={it.href}
            className={styles.tab}
            aria-current={it.key === active ? 'page' : undefined}
            onClick={(e) => {
              // detail 0: Enter trên bàn phím. Thao tác bằng bàn phím không có hoạt ảnh.
              animateNext.current = e.detail !== 0
            }}
          >
            {it.label}
            {it.count != null && <span className={styles.count}>{qty(it.count)}</span>}
          </Link>
        ))}
        <span ref={bar} className={styles.bar} aria-hidden="true" />
      </div>
    </nav>
  )
}
