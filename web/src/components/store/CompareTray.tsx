'use client'

import { Plus, X } from '@phosphor-icons/react/dist/ssr'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'

import styles from './CompareTray.module.css'
import { useLocalIds } from './useLocalIds'
import { useStoredItems } from './useStoredItems'

// Product pages have their own sticky buy bar, like BottomBar they get no tray (their cards pass compare={false}).
const HIDDEN_ON = ['/so-sanh', '/gio-hang', '/dat-hang', '/nhanh', '/san-pham']

const CAP = 3

export function CompareTray() {
  const [stored, setIds] = useLocalIds('qk-compare')
  const pathname = usePathname()
  const tray = useRef<HTMLDivElement>(null)
  const [trayH, setTrayH] = useState(0)
  // localStorage can be edited by hand: never show or link more than the compare page takes.
  const ids = useMemo(() => stored.slice(0, CAP), [stored])
  const items = useStoredItems(ids, setIds)
  // Only products the server has answered for take a slot; ids it does not know are dropped from the list.
  const shown = ids.flatMap((id) => items.get(id) ?? [])

  const suppressed = HIDDEN_ON.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  const visible = shown.length > 0 && !suppressed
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
            const it = shown[i]
            return it ? (
              <li key={it.id} className={styles.slot}>
                <span className={styles.thumb}>{it.image ? <Image src={it.image} alt="" fill sizes="38px" /> : null}</span>
                <span className={styles.slotName}>{it.name}</span>
              </li>
            ) : (
              <li key={`e${i}`} className={`${styles.slot} ${styles.empty}`} data-empty>
                <Plus size={16} aria-hidden="true" />
                <span>Chọn sản phẩm</span>
              </li>
            )
          })}
        </ul>
        <Link className={styles.go} href={`/so-sanh?ids=${shown.map((it) => encodeURIComponent(it.id)).join(',')}`}>
          So sánh ({shown.length})
        </Link>
        <button
          type="button"
          className={styles.clear}
          aria-label="Bỏ hết sản phẩm khỏi khay so sánh"
          onClick={() => {
            // The tray turns inert: hand focus to the main content first, so the keyboard does not drop to <body>.
            if (tray.current?.contains(document.activeElement)) document.getElementById('main')?.focus({ preventScroll: true })
            setIds([])
          }}
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
    </>
  )
}
