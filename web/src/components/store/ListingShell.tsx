'use client'

import { useMemo, type ReactNode } from 'react'

import { activeChips, type Facet } from '@/lib/domain/listingUi'
import type { ListingFilters } from '@/lib/domain/types'

import { ActiveChips } from './ActiveChips'
import { FilterFields, MobileFilters, type FilterModel } from './FilterPanel'
import { ListingNavProvider, useListingNav } from './ListingNav'
import styles from './ListingShell.module.css'
import { QuoteRequest } from './QuoteRequest'
import { SortSelect } from './SortSelect'

type Props = {
  model: FilterModel
  brandNames: Record<string, string>
  facets: Facet[]
  filters: ListingFilters
  total: number
  children: ReactNode
}

function Inner({ model, brandNames, facets, total, children }: Props) {
  const nav = useListingNav()
  const filters = nav.filters
  const chips = useMemo(() => activeChips(filters, { brandNames, defs: model.defs }), [filters, brandNames, model.defs])
  return (
    <div className={styles.layout}>
      <aside className={styles.aside} aria-label="Bộ lọc">
        <FilterFields model={model} value={filters} onChange={nav.apply} />
      </aside>
      <div className={styles.results}>
        <div className={styles.toolbar}>
          <MobileFilters model={model} facets={facets} value={filters} activeCount={chips.length} onApply={nav.apply} />
          <p className={styles.count} aria-live="polite">
            {total} sản phẩm
          </p>
          <QuoteRequest />
          <SortSelect value={filters.sort} onChange={(sort) => nav.apply({ ...filters, sort })} />
        </div>
        <ActiveChips chips={chips} onRemove={nav.apply} onClear={nav.clearAll} />
        <div className={styles.fade} data-pending={nav.pending ? 'true' : undefined} aria-busy={nav.pending}>
          {children}
        </div>
      </div>
    </div>
  )
}

export function ListingShell(props: Props) {
  return (
    <ListingNavProvider filters={props.filters}>
      <Inner {...props} />
    </ListingNavProvider>
  )
}
