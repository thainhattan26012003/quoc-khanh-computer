'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

import styles from './GamingMoment.module.css'

/**
 * The page's one "moment": the product pictures in this dark section fade and scale in once, the first time the
 * section enters the viewport. Server HTML is fully visible; the section is only "armed" (pictures hidden) after
 * hydration when it is still below the fold, so nothing flashes and nothing is lost without JS or with reduced motion.
 */
export function GamingMoment({ children, labelledBy }: { children: ReactNode; labelledBy: string }) {
  const ref = useRef<HTMLElement>(null)
  const [state, setState] = useState<'idle' | 'armed' | 'done'>('idle')

  useEffect(() => {
    const el = ref.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches || typeof IntersectionObserver === 'undefined') return
    if (el.getBoundingClientRect().top < window.innerHeight * 0.85) return
    setState('armed')
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setState('done')
          io.disconnect()
        }
      },
      { threshold: 0.2 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <section ref={ref} id="home-gaming" className={styles.section} data-theme="dark" data-moment={state} aria-labelledby={labelledBy}>
      {children}
    </section>
  )
}
