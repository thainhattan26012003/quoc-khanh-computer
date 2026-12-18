'use client'

import { CaretDown } from '@phosphor-icons/react/dist/ssr'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useId, useRef, useState } from 'react'

import { categoryHref } from '@/lib/categoryPath'
import type { CategoryNode } from '@/lib/data/categories'

import styles from './MegaNav.module.css'

type Open = { id: string; originX: number } | null

export function MegaNav({ tree }: { tree: CategoryNode[] }) {
  const baseId = useId()
  const navRef = useRef<HTMLElement>(null)
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const lastPointer = useRef('mouse')
  const [open, setOpen] = useState<Open>(null)
  // True while a menu is already open: switching to another one then skips the animation.
  const [instant, setInstant] = useState(false)
  const pathname = usePathname()

  const openRef = useRef<Open>(null)
  const setOpenState = useCallback((v: Open) => {
    openRef.current = v
    setOpen(v)
  }, [])

  // keyboard opens and switching between menus skip the animation; pointer opens from closed animate.
  const show = useCallback(
    (id: string, source: 'pointer' | 'keyboard') => {
      clearTimeout(closeTimer.current)
      const nav = navRef.current
      const btn = buttons.current.get(id)
      if (!nav || !btn) return
      const n = nav.getBoundingClientRect()
      const b = btn.getBoundingClientRect()
      const cur = openRef.current
      if (cur?.id === id) return
      setInstant(source === 'keyboard' || cur !== null)
      setOpenState({ id, originX: b.left - n.left + b.width / 2 })
    },
    [setOpenState],
  )

  const close = useCallback(
    (returnFocus: boolean) => {
      clearTimeout(closeTimer.current)
      const cur = openRef.current
      setOpenState(null)
      setInstant(false)
      if (cur && returnFocus) buttons.current.get(cur.id)?.focus()
    },
    [setOpenState],
  )

  useEffect(() => {
    close(false)
  }, [pathname, close])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(true)
    }
    const onDown = (e: PointerEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) close(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open, close])

  useEffect(() => () => clearTimeout(closeTimer.current), [])

  const hoverIn = (id: string) => (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') show(id, 'pointer')
  }
  const hoverOut = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    clearTimeout(closeTimer.current)
    closeTimer.current = setTimeout(() => close(false), 140)
  }

  return (
    <nav ref={navRef} className={styles.nav} aria-label="Danh mục sản phẩm" onPointerLeave={hoverOut}>
      <ul className={styles.list}>
        {tree.map((top) => {
          const panelId = `${baseId}-panel-${top.id}`
          const isOpen = open?.id === top.id
          const href = categoryHref(top, tree)
          const here = pathname === href || pathname.startsWith(`${href}/`) ? 'true' : undefined
          return (
            <li key={top.id} className={styles.item} onPointerEnter={hoverIn(top.id)}>
              {top.children.length === 0 ? (
                <Link className={styles.trigger} href={href} aria-current={here}>
                  {top.name}
                </Link>
              ) : (
                <>
                  <button
                    ref={(el) => {
                      if (el) buttons.current.set(top.id, el)
                      else buttons.current.delete(top.id)
                    }}
                    type="button"
                    className={styles.trigger}
                    aria-current={here}
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onPointerDown={(e) => {
                      lastPointer.current = e.pointerType
                    }}
                    onClick={(e) => {
                      const keyboard = e.detail === 0
                      // A mouse click on a menu that hover already opened keeps it open; a second tap (touch, pen) closes it.
                      if (isOpen) {
                        if (keyboard || lastPointer.current !== 'mouse') close(false)
                      } else show(top.id, keyboard ? 'keyboard' : 'pointer')
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowDown' && !isOpen) {
                        e.preventDefault()
                        show(top.id, 'keyboard')
                      }
                    }}
                  >
                    {top.name}
                    <CaretDown size={14} aria-hidden="true" className={styles.caret} />
                  </button>
                  <div
                    id={panelId}
                    hidden={!isOpen}
                    data-instant={isOpen ? String(instant) : undefined}
                    className={`${styles.panel} ${instant ? styles.instant : ''}`}
                    style={isOpen ? ({ '--origin-x': `${open.originX}px` } as React.CSSProperties) : undefined}
                  >
                    <div className={styles.panelInner}>
                      <div className={styles.groups}>
                        <Link className={styles.all} href={categoryHref(top, tree)}>
                          Xem tất cả {top.name}
                        </Link>
                        <ul className={styles.children}>
                          {top.children.map((c) => (
                            <li key={c.id}>
                              <Link className={styles.link} href={categoryHref(c, tree)}>
                                {c.name}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                      {top.topBrands.length > 0 ? (
                        <div className={styles.brands}>
                          <p className={styles.brandsTitle}>Hãng nổi bật</p>
                          <ul className={styles.brandList}>
                            {top.topBrands.map((b) => (
                              <li key={b.slug}>
                                <Link className={styles.link} href={`${categoryHref(top, tree)}?brand=${b.slug}`}>
                                  {b.name}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </>
              )}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
