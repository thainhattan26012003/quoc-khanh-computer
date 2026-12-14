'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'

import { buildLineViews, type CartItemData } from '@/lib/checkout'

import { useCart } from './CartProvider'

type Data = { items: Map<string, CartItemData>; fetched: Set<string> }
const EMPTY: Data = { items: new Map(), fetched: new Set() }

/**
 * Current server-side data (name, image, price, stock) for the cart lines. Fetches only ids it has not
 * seen yet, so removing a line never flashes a loading state; a fresh mount always re-reads prices.
 */
export function useCartItems() {
  const { lines, hydrated } = useCart()
  const [data, setData] = useState<Data>(EMPTY)
  const [error, setError] = useState(false)
  const [nonce, setNonce] = useState(0)

  const ids = useMemo(() => [...new Set(lines.map((l) => l.productId))], [lines])
  const pending = ids.filter((id) => !data.fetched.has(id))
  const pendingKey = pending.join(',')

  useEffect(() => {
    if (!hydrated || !pendingKey) return
    const ctrl = new AbortController()
    setError(false)
    fetch(`/cart-items.json?ids=${encodeURIComponent(pendingKey)}`, { signal: ctrl.signal, cache: 'no-store' })
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status))
        return r.json() as Promise<{ items: CartItemData[] }>
      })
      .then((body) => {
        setData((d) => {
          const items = new Map(d.items)
          const fetched = new Set(d.fetched)
          for (const id of pendingKey.split(',')) {
            fetched.add(id)
            items.delete(id)
          }
          for (const it of body.items) items.set(it.id, it)
          return { items, fetched }
        })
      })
      .catch((e: unknown) => {
        if (!(e instanceof DOMException && e.name === 'AbortError')) setError(true)
      })
    return () => ctrl.abort()
  }, [pendingKey, hydrated, nonce])

  /** Forget everything and read again (after the server rejected a line). */
  const reload = useCallback(() => {
    setData(EMPTY)
    setNonce((n) => n + 1)
  }, [])

  /** Replace the data with a fresh read done elsewhere (the pre-submit price check). */
  const apply = useCallback((fresh: CartItemData[], ids: string[]) => {
    setError(false)
    setData({ items: new Map(fresh.map((i) => [i.id, i])), fetched: new Set(ids) })
  }, [])

  const status: 'loading' | 'ready' | 'error' = !hydrated ? 'loading' : ids.length === 0 ? 'ready' : error ? 'error' : pending.length > 0 ? 'loading' : 'ready'
  const views = useMemo(() => buildLineViews(lines, data.items), [lines, data.items])
  return { status, views, items: data.items, reload, apply, retry: () => setNonce((n) => n + 1) }
}
