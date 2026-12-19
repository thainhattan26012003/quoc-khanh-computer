'use client'

import type { PointerEvent, ReactNode } from 'react'

/**
 * Follows a real mouse across the `[data-tile]` children: writes the pointer position inside the hovered tile to its
 * `--mx` / `--my`, which the tile's white spotlight gradient reads. Touch and pen are ignored.
 */
export function Spotlight({ className, children }: { className?: string; children: ReactNode }) {
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return
    const tile = (e.target as Element).closest<HTMLElement>('[data-tile]')
    if (!tile || !e.currentTarget.contains(tile)) return
    const r = tile.getBoundingClientRect()
    tile.style.setProperty('--mx', `${e.clientX - r.left}px`)
    tile.style.setProperty('--my', `${e.clientY - r.top}px`)
  }
  return (
    <div className={className} onPointerMove={move}>
      {children}
    </div>
  )
}
