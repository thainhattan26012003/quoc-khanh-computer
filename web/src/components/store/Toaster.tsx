'use client'

import { useEffect, useState } from 'react'
import { Toaster as Sonner } from 'sonner'

/** One Toaster for the whole frontend: bottom-center above the bottom bar on mobile, top-right on desktop. */
export function Toaster() {
  const [desktop, setDesktop] = useState(true)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)')
    const sync = () => setDesktop(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])
  return (
    <Sonner
      theme="light"
      position={desktop ? 'top-right' : 'bottom-center'}
      mobileOffset={{ bottom: 'calc(72px + env(safe-area-inset-bottom))', left: 12, right: 12 }}
      duration={4000}
    />
  )
}
