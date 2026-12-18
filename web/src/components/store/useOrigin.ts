'use client'

import { useSyncExternalStore } from 'react'

const noSubscribe = () => () => {}

/** Site origin for links sent through Zalo: NEXT_PUBLIC_SITE_URL when set, else the browser's origin. */
export function useOrigin(): string {
  return useSyncExternalStore(
    noSubscribe,
    () => process.env.NEXT_PUBLIC_SITE_URL || window.location.origin,
    () => process.env.NEXT_PUBLIC_SITE_URL || '',
  )
}
