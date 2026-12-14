'use client'

import { X } from '@phosphor-icons/react/dist/ssr'
import { usePathname } from 'next/navigation'
import {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'

import { shouldDismissSwipe } from '@/lib/swipe'

import styles from './Cart.module.css'
import { OPEN_CART_EVENT } from './cartEvent'
import { CartLines } from './CartLines'

const CLOSE_MS = 250
const SHEET_QUERY = '(max-width: 767px)'

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** usePathname is runtime data, so it lives in its own Suspense boundary instead of blocking the layout. */
function CloseOnNavigate({ onChange }: { onChange: () => void }) {
  const pathname = usePathname()
  useEffect(() => {
    onChange()
  }, [pathname, onChange])
  return null
}

type Drag = { id: number; y0: number; t0: number; height: number }

/**
 * Native <dialog>: Esc, focus trap and focus return to the trigger come from the browser.
 * Desktop slides in from the right, a phone gets a bottom sheet that can be swiped down.
 */
export function CartDrawer() {
  const dlg = useRef<HTMLDialogElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const drag = useRef<Drag | null>(null)
  const [mounted, setMounted] = useState(false)

  const finish = useCallback(() => {
    const d = dlg.current
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    if (!d) return
    if (d.open) d.close()
    delete d.dataset.closing
    d.style.removeProperty('transform')
    d.style.removeProperty('transition')
    setMounted(false)
  }, [])

  const close = useCallback(() => {
    const d = dlg.current
    if (!d?.open || d.dataset.closing) return
    if (prefersReducedMotion()) return finish()
    d.dataset.closing = '1'
    timer.current = setTimeout(finish, CLOSE_MS)
  }, [finish])

  useEffect(() => {
    const open = () => {
      const d = dlg.current
      if (!d || d.open) return
      if (timer.current) clearTimeout(timer.current)
      delete d.dataset.closing
      setMounted(true)
      d.showModal()
    }
    window.addEventListener(OPEN_CART_EVENT, open)
    return () => {
      window.removeEventListener(OPEN_CART_EVENT, open)
      if (timer.current) clearTimeout(timer.current)
    }
  }, [])

  // Navigating (Đặt hàng, browser back) closes the drawer at once; the new page is the feedback.
  const closeNow = useCallback(() => {
    if (dlg.current?.open) finish()
  }, [finish])

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dlg.current
    if ((e.target as Element).closest('button')) return // a tap on Đóng must stay a click, not start a drag
    if (!d || drag.current || !e.isPrimary || !window.matchMedia(SHEET_QUERY).matches) return // extra touches are ignored
    drag.current = { id: e.pointerId, y0: e.clientY, t0: e.timeStamp, height: d.offsetHeight }
    e.currentTarget.setPointerCapture(e.pointerId)
    d.style.transition = 'none'
  }
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = drag.current
    if (!g || e.pointerId !== g.id || !dlg.current) return
    dlg.current.style.transform = `translateY(${Math.max(0, e.clientY - g.y0)}px)`
  }
  const endDrag = (e: ReactPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const g = drag.current
    const d = dlg.current
    if (!g || e.pointerId !== g.id || !d) return
    drag.current = null
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId)
    const dismiss =
      !cancelled &&
      shouldDismissSwipe({ dy: e.clientY - g.y0, dt: e.timeStamp - g.t0, height: g.height })
    if (dismiss && prefersReducedMotion()) return finish()
    d.style.transition = `transform ${CLOSE_MS}ms var(--ease-drawer)`
    d.style.transform = dismiss ? 'translateY(100%)' : 'translateY(0)'
    timer.current = setTimeout(() => {
      if (dismiss) finish()
      else {
        d.style.removeProperty('transition')
        d.style.removeProperty('transform')
      }
    }, CLOSE_MS)
  }

  return (
    <>
      <Suspense fallback={null}>
        <CloseOnNavigate onChange={closeNow} />
      </Suspense>
      <dialog
        ref={dlg}
        className={styles.drawer}
        aria-labelledby="cart-drawer-title"
        onCancel={(e) => {
          e.preventDefault() // run the exit animation instead of vanishing
          close()
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) close()
        }}
      >
        <div className={styles.panel}>
          <div
            className={styles.head}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={(e) => endDrag(e, false)}
            onPointerCancel={(e) => endDrag(e, true)}
          >
            <span className={styles.grab} aria-hidden="true" />
            <h2 id="cart-drawer-title" className={styles.title}>
              Giỏ hàng
            </h2>
            <button
              type="button"
              className={styles.close}
              onClick={close}
              aria-label="Đóng giỏ hàng"
            >
              <X size={24} aria-hidden="true" />
            </button>
          </div>
          <div className={styles.body}>{mounted ? <CartLines onNavigate={finish} /> : null}</div>
        </div>
      </dialog>
    </>
  )
}
