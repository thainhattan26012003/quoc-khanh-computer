'use client'

import { Clock } from '@phosphor-icons/react/dist/ssr'
import { useSyncExternalStore } from 'react'

import { saleEndsLabel } from '@/lib/domain/effects'

import styles from './SaleEndsNote.module.css'

const noSubscribe = () => () => {}

/**
 * "Giá giảm đến hết dd/mm", worked out in the browser: pages and deals are cached for long, so a label computed on the
 * server would outlive the date. No date → nothing. A date → one reserved line (no layout shift after hydration),
 * filled once the browser knows today; it stays an empty line when the date has passed.
 */
export function SaleEndsNote({ iso, className }: { iso: string | null; className?: string }) {
  const label = useSyncExternalStore(
    noSubscribe,
    () => saleEndsLabel(iso, new Date()),
    () => null,
  )
  if (!iso) return null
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
