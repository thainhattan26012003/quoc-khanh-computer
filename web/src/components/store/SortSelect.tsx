'use client'

import { useId } from 'react'

import { SORT_OPTIONS } from '@/lib/domain/listingUi'
import type { ListingFilters } from '@/lib/domain/types'

import styles from './ListingShell.module.css'

export function SortSelect({ value, onChange }: { value: ListingFilters['sort']; onChange(v: ListingFilters['sort']): void }) {
  const id = useId()
  return (
    <div className={styles.sort}>
      <label htmlFor={id}>Sắp xếp</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as ListingFilters['sort'])}>
        {SORT_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  )
}
