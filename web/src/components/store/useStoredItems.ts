'use client'

import { useEffect, useState } from 'react'

import type { CartItemData } from '@/lib/checkout'

type SetIds = (next: (current: string[]) => string[]) => void

/**
 * Display data (/cart-items.json) for ids kept in localStorage (compare tray, recently viewed). Ids the route does not
 * return (edited by hand, deleted or unpublished products) are dropped from the stored list through `set`, so they never
 * become blank slots or count towards a cap. A failed or aborted request changes nothing.
 */
export function useStoredItems(ids: string[], set: SetIds): Map<string, CartItemData> {
  // A stable dependency for the effect that still holds every id exactly as stored.
  const key = JSON.stringify(ids)
  const [items, setItems] = useState<Map<string, CartItemData>>(() => new Map())

  useEffect(() => {
    const wanted = JSON.parse(key) as string[]
    if (wanted.length === 0) return
    const ac = new AbortController()
    fetch(`/cart-items.json?ids=${encodeURIComponent(wanted.join(','))}`, { signal: ac.signal })
      .then((r) => (r.ok ? (r.json() as Promise<{ items?: CartItemData[] }>) : null))
      .then((body) => {
        if (!body?.items) return
        const found = new Map(body.items.map((i) => [i.id, i]))
        setItems((prev) => new Map([...prev, ...found]))
        const gone = new Set(wanted.filter((id) => !found.has(id)))
        // The updater reads the list as stored now: ids added while the request was out are kept.
        if (gone.size > 0) set((current) => current.filter((id) => !gone.has(id)))
      })
      // Aborted or offline: keep what is shown.
      .catch(() => {})
    return () => ac.abort()
  }, [key, set])

  return items
}
