'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from 'react'

import { CART_KEY, cartCount, cartReducer, parseCart, serializeCart, type CartLine } from '@/lib/cart'

type CartApi = {
  lines: CartLine[]
  add(id: string, qty?: number): void
  setQty(id: string, qty: number): void
  remove(id: string): void
  clear(): void
  count: number
  /** False on the server and until localStorage has been read after mount. */
  hydrated: boolean
}

const CartContext = createContext<CartApi | null>(null)

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, dispatch] = useReducer(cartReducer, [] as CartLine[])
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    let stored: CartLine[] = []
    try {
      stored = parseCart(window.localStorage.getItem(CART_KEY))
    } catch {
      // Storage blocked (private mode): run with an in-memory cart.
    }
    dispatch({ type: 'set', lines: stored })
    setHydrated(true)

    const onStorage = (e: StorageEvent) => {
      if (e.key === CART_KEY || e.key === null) dispatch({ type: 'set', lines: parseCart(e.newValue) })
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    if (!hydrated) return
    try {
      window.localStorage.setItem(CART_KEY, serializeCart(lines))
    } catch {
      // Quota or blocked storage: keep going in memory.
    }
  }, [lines, hydrated])

  const add = useCallback((id: string, qty = 1) => dispatch({ type: 'add', id, qty }), [])
  const setQty = useCallback((id: string, qty: number) => dispatch({ type: 'setQty', id, qty }), [])
  const remove = useCallback((id: string) => dispatch({ type: 'remove', id }), [])
  const clear = useCallback(() => dispatch({ type: 'clear' }), [])

  const value = useMemo<CartApi>(
    () => ({ lines, add, setQty, remove, clear, count: cartCount(lines), hydrated }),
    [lines, add, setQty, remove, clear, hydrated],
  )
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart(): CartApi {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart phải nằm trong <CartProvider>')
  return ctx
}
