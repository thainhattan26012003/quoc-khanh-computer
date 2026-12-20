'use client'

import { useEffect, useMemo, useState } from 'react'

import type { StaffSearch } from '@/lib/staff/search'

const MAX_QUERY = 60
const DEBOUNCE_MS = 150

export type Remote =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ok'; data: StaffSearch }

type Fetched = { term: string; data: StaffSearch | null }

/**
 * Phiếu, đơn hàng, nhà cung cấp: hỏi `/api/staff/search` sau 150ms ngưng gõ, bỏ câu hỏi cũ khi gõ tiếp. Dưới 2 ký tự
 * thì không hỏi. Kết quả chỉ dùng khi đúng câu đang gõ (không hiện kết quả của câu trước).
 */
export function useRemoteSearch(q: string): Remote {
  const term = q.trim().slice(0, MAX_QUERY)
  const [fetched, setFetched] = useState<Fetched | null>(null)

  useEffect(() => {
    if (term.length < 2) return
    const ctrl = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/staff/search?q=${encodeURIComponent(term)}`, {
          credentials: 'same-origin',
          cache: 'no-store',
          signal: ctrl.signal,
        })
        if (!res.ok) throw new Error(String(res.status))
        setFetched({ term, data: (await res.json()) as StaffSearch })
      } catch {
        if (!ctrl.signal.aborted) setFetched({ term, data: null })
      }
    }, DEBOUNCE_MS)
    return () => {
      window.clearTimeout(timer)
      ctrl.abort()
    }
  }, [term])

  return useMemo<Remote>(() => {
    if (term.length < 2) return { status: 'idle' }
    if (!fetched || fetched.term !== term) return { status: 'loading' }
    return fetched.data ? { status: 'ok', data: fetched.data } : { status: 'error' }
  }, [term, fetched])
}
