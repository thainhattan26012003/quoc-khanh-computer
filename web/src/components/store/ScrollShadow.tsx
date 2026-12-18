'use client'

import { useEffect, useRef } from 'react'

const THRESHOLD = 40

/** Marks the nearest <header> with data-scrolled once the page is scrolled past 40px. */
export function ScrollShadow() {
  const marker = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const header = marker.current?.closest('header')
    if (!header) return
    const update = () => header.toggleAttribute('data-scrolled', window.scrollY > THRESHOLD)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])

  return <span ref={marker} hidden />
}
