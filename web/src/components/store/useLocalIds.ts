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

export function useLocalIds(key: LocalKey): [ids: string[], set: (next: string[]) => void] {
  const ids = useSyncExternalStore(
    subscribe,
    () => snapshot(key),
    () => EMPTY,
  )
  const set = useCallback(
    (next: string[]) => {
      try {
        window.localStorage.setItem(key, JSON.stringify(next))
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
