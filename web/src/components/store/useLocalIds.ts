'use client'

import { useCallback, useSyncExternalStore } from 'react'

import { readIds } from '@/lib/domain/localList'

export type LocalKey = 'qk-compare' | 'qk-recent'

const LOCAL_EVENT = 'qk-local'
const EMPTY: string[] = []

// useSyncExternalStore needs a referentially stable snapshot: cache the parsed array per raw string.
const cache = new Map<string, { raw: string | null; ids: string[] }>()

function snapshot(key: LocalKey): string[] {
  let raw: string | null = null
  try {
    raw = window.localStorage.getItem(key)
  } catch {
    return EMPTY
  }
  const hit = cache.get(key)
  if (hit && hit.raw === raw) return hit.ids
  const ids = readIds(raw)
  cache.set(key, { raw, ids })
  return ids
}

function subscribe(cb: () => void) {
  window.addEventListener('storage', cb)
  window.addEventListener(LOCAL_EVENT, cb)
  return () => {
    window.removeEventListener('storage', cb)
    window.removeEventListener(LOCAL_EVENT, cb)
  }
}

/**
 * `set` also takes an updater, called with the list as stored right now. Use it from an effect: while hydrating, the
 * `ids` a component renders with are the empty server snapshot, and writing from those would wipe the stored list.
 */
export function useLocalIds(key: LocalKey): [ids: string[], set: (next: string[] | ((current: string[]) => string[])) => void] {
  const ids = useSyncExternalStore(
    subscribe,
    () => snapshot(key),
    () => EMPTY,
  )
  const set = useCallback(
    (next: string[] | ((current: string[]) => string[])) => {
      try {
        const list = typeof next === 'function' ? next(snapshot(key)) : next
        window.localStorage.setItem(key, JSON.stringify(list))
      } catch {
        // storage unavailable (private mode, quota): the feature stays silently off
        return
      }
      window.dispatchEvent(new CustomEvent(LOCAL_EVENT))
    },
    [key],
  )
  return [ids, set]
}
