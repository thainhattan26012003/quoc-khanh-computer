'use client'

import { usePathname, useRouter } from 'next/navigation'
import { createContext, useCallback, useContext, useMemo, useOptimistic, useTransition, type ReactNode } from 'react'

import { serializeFilters } from '@/lib/domain/filters'
import type { ListingFilters } from '@/lib/domain/types'

type Nav = { filters: ListingFilters; apply(next: ListingFilters): void; clearAll(): void; pending: boolean }

const NavContext = createContext<Nav | null>(null)

/** Writes filter state to the URL (push, so Back steps through filter states; no scroll jump) and exposes the pending flag for the cross-fade. */
export function ListingNavProvider({ filters, children }: { filters: ListingFilters; children: ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const [pending, start] = useTransition()
  // Controls reflect the click at once; they settle on the server's answer when the transition ends.
  const [optimistic, setOptimistic] = useOptimistic(filters)

  const go = useCallback(
    (next: ListingFilters) => {
      const qs = serializeFilters(next)
      start(() => {
        setOptimistic(next)
        router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
      })
    },
    [router, pathname, setOptimistic],
  )
  const apply = useCallback((next: ListingFilters) => go({ ...next, page: 1 }), [go])
  const clearAll = useCallback(() => go({ brands: [], inStockOnly: false, attrs: {}, sort: optimistic.sort, page: 1 }), [go, optimistic.sort])

  const value = useMemo(() => ({ filters: optimistic, apply, clearAll, pending }), [optimistic, apply, clearAll, pending])
  return <NavContext.Provider value={value}>{children}</NavContext.Provider>
}

export function useListingNav(): Nav {
  const v = useContext(NavContext)
  if (!v) throw new Error('useListingNav must be used inside ListingNavProvider')
  return v
}
