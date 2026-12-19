'use client'

import { useEffect, useRef, useState } from 'react'

import type { CardProduct } from '@/lib/domain/types'

import { ProductCard } from '../store/ProductCard'
import styles from './FeaturedTabs.module.css'

type Tab = 'best' | 'new'
const TABS: { id: Tab; label: string }[] = [
  { id: 'best', label: 'Bán chạy' },
  { id: 'new', label: 'Mới về' },
]
const FADE_MS = 160

/**
 * Best sellers / new arrivals: a plain toggle, nothing rotates by itself. An orange bar slides under the chosen tab;
 * the grid fades out for 160ms, swaps, and fades back in (swaps at once with reduced motion).
 */
export function FeaturedTabs({ best, fresh }: { best: CardProduct[]; fresh: CardProduct[] }) {
  const [tab, setTab] = useState<Tab>('best')
  const [shown, setShown] = useState<Tab>('best')
  const [fading, setFading] = useState(false)
  // Tab boxes, measured after hydration; until then the chosen tab draws its own static underline.
  const [boxes, setBoxes] = useState<{ x: number; w: number }[] | null>(null)
  const group = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    const el = group.current
    if (!el) return
    const buttons = [...el.querySelectorAll('button')]
    // Fires once on observe, then again when a tab's width changes (web font swap, resize).
    const ro = new ResizeObserver(() => setBoxes(buttons.map((b) => ({ x: b.offsetLeft, w: b.offsetWidth }))))
    buttons.forEach((b) => ro.observe(b))
    return () => ro.disconnect()
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])

  const choose = (next: Tab) => {
    if (next === tab) return
    setTab(next)
    clearTimeout(timer.current)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setFading(false)
      setShown(next)
      return
    }
    setFading(true)
    timer.current = setTimeout(() => {
      setShown(next)
      setFading(false)
    }, FADE_MS)
  }

  const list = shown === 'best' ? best : fresh
  const box = boxes?.[TABS.findIndex((t) => t.id === tab)]
  return (
    <>
      <div ref={group} className={styles.tabs} role="group" aria-label="Loại sản phẩm" data-measured={box ? '' : undefined}>
        {TABS.map((t) => (
          <button key={t.id} type="button" className={`${styles.tab} ${tab === t.id ? styles.on : ''}`} aria-pressed={tab === t.id} onClick={() => choose(t.id)}>
            {t.label}
          </button>
        ))}
        {/* Mounted already in place, so it only animates between tabs, never on load. */}
        {box ? <span className={styles.ind} data-ind aria-hidden="true" style={{ transform: `translateX(${box.x}px) scaleX(${box.w / 100})` }} /> : null}
      </div>
      <ul className={styles.grid} data-fading={fading ? '' : undefined}>
        {list.map((p) => (
          <li key={p.id}>
            <ProductCard p={p} />
          </li>
        ))}
      </ul>
    </>
  )
}
