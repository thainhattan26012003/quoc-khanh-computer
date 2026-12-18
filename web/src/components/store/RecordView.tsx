'use client'

import { useEffect } from 'react'

import { pushRecent } from '@/lib/domain/localList'

import { useLocalIds } from './useLocalIds'

/** Product page: puts this product first in "Bạn vừa xem" (qk-recent, 8 at most). Renders nothing. */
export function RecordView({ id }: { id: string }) {
  const [, setRecent] = useLocalIds('qk-recent')
  useEffect(() => {
    // Updater form: reads the stored list now, not the empty one this component saw while hydrating.
    setRecent((list) => pushRecent(list, id, 8))
  }, [id, setRecent])
  return null
}
