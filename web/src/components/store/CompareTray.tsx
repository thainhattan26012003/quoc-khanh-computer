'use client'

import { Plus, X } from '@phosphor-icons/react/dist/ssr'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'

import styles from './CompareTray.module.css'
import { useLocalIds } from './useLocalIds'

type Item = { id: string; name: string; image: string | null }

// Product pages have their own sticky buy bar, like BottomBar they get no tray.
const HIDDEN_ON = ['/so-sanh', '/gio-hang', '/dat-hang', '/nhanh', '/san-pham']

const CAP = 3

export function CompareTray() {
  const [stored, setIds] = useLocalIds('qk-compare')
  const pathname = usePathname()
  const [items, setItems] = useState<Record<string, Item>>({})
  const tray = useRef<HTMLDivElement>(null)
  const [trayH, setTrayH] = useState(0)
  // localStorage can be edited by hand: never show or link more than the compare page takes.
  const ids = useMemo(() => stored.slice(0, CAP), [stored])
  const key = ids.join(',')

  useEffect(() => {
    if (!key) return
    const ac = new AbortController()
    fetch(`/cart-items.json?ids=${encodeURIComponent(key)}`, { signal: ac.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { items?: Item[] } | null) => {
        if (d?.items) setItems(Object.fromEntries(d.items.map((i) => [i.id, i])))
      })
      .catch(() => {})
    return () => ac.abort()
  }, [key])

  const suppressed = HIDDEN_ON.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  const visible = ids.length > 0 && !suppressed
  const slots = [0, 1, 2]

  // While shown, the fixed tray gets an equal block of space at the end of the page, so it never covers the footer.
  useEffect(() => {
    const el = tray.current
    if (!visible || !el) return
    const measure = () => setTrayH(el.offsetHeight)
    measure()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [visible])

  return (
    <>
      <div className={styles.spacer} style={{ height: visible ? trayH : 0 }} aria-hidden="true" />
      <div ref={tray} className={`${styles.tray} ${visible ? '' : styles.hidden}`} data-testid="compare-tray" aria-hidden={!visible} inert={!visible}>
        <ul className={styles.slots}>
          {slots.map((i) => {
            const id = ids[i]
            const it = id ? items[id] : undefined
            return id ? (
              <li key={id} className={styles.slot}>
                <span className={styles.thumb}>
                  {it?.image ? <Image src={it.image} alt="" fill sizes="38px" /> : null}
                </span>
                <span className={styles.slotName}>{it?.name ?? ''}</span>
              </li>
            ) : (
              <li key={`e${i}`} className={`${styles.slot} ${styles.empty}`}>
                <Plus size={16} aria-hidden="true" />
                <span>Chọn sản phẩm</span>
              </li>
            )
          })}
        </ul>
        <Link className={styles.go} href={`/so-sanh?ids=${ids.map(encodeURIComponent).join(',')}`}>
          So sánh ({ids.length})
        </Link>
        <button type="button" className={styles.clear} aria-label="Bỏ hết sản phẩm khỏi khay so sánh" onClick={() => setIds([])}>
          <X size={20} aria-hidden="true" />
        </button>
      </div>
    </>
  )
}
