'use client'

import { Clock } from '@phosphor-icons/react/dist/ssr'
import { useSyncExternalStore } from 'react'

import { saleEndsLabel } from '@/lib/domain/effects'

import styles from './SaleEndsNote.module.css'

const noSubscribe = () => () => {}

/**
 * "Giá giảm đến hết dd/mm", worked out in the browser: pages and deals are cached for long, so a label computed on the
 * server would outlive the date.
 * - No date: nothing (known on the server, so nothing moves).
 * - A date, before the browser has checked it (server HTML, first paint): one empty reserved line, so a date that is
 *   still running fills it in without shifting anything.
 * - Checked: the label, or nothing at all once the date has passed.
 */
export function SaleEndsNote({ iso, className }: { iso: string | null; className?: string }) {
  // undefined = not checked yet (server snapshot); null = the date has passed.
  const label = useSyncExternalStore<string | null | undefined>(
    noSubscribe,
    () => saleEndsLabel(iso, new Date()),
    () => undefined,
  )
  if (!iso || label === null) return null
  return (
    <p className={className ? `${styles.note} ${className}` : styles.note} data-sale-ends>
      {label ? (
        <>
          <Clock size={15} aria-hidden="true" />
          <span>{label}</span>
        </>
      ) : null}
    </p>
  )
}
