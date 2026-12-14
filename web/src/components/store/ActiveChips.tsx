'use client'

import { X } from '@phosphor-icons/react/dist/ssr'

import type { FilterChip } from '@/lib/domain/listingUi'
import type { ListingFilters } from '@/lib/domain/types'

import styles from './ListingShell.module.css'

export function ActiveChips({ chips, onRemove, onClear }: { chips: FilterChip[]; onRemove(next: ListingFilters): void; onClear(): void }) {
  if (chips.length === 0) return null
  return (
    <ul className={styles.chips} aria-label="Bộ lọc đang chọn">
      {chips.map((c) => (
        <li key={c.key}>
          <button type="button" className={styles.chip} aria-label={`Bỏ lọc ${c.label}`} onClick={() => onRemove(c.next)}>
            {c.label}
            <X size={14} aria-hidden="true" />
          </button>
        </li>
      ))}
      <li>
        <button type="button" className={styles.clearAll} onClick={onClear}>
          Xóa tất cả
        </button>
      </li>
    </ul>
  )
}
