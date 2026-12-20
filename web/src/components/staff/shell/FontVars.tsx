import { IBM_Plex_Mono, IBM_Plex_Sans } from 'next/font/google'
import type { ReactNode } from 'react'

// Cùng cấu hình với app/(frontend)/layout.tsx: một bộ file chữ cho cả trang khách và quản trị.
const plexSans = IBM_Plex_Sans({ weight: ['400', '500', '600'], subsets: ['latin', 'vietnamese'], display: 'swap' })
const plexMono = IBM_Plex_Mono({ weight: ['400', '500'], subsets: ['latin', 'vietnamese'], display: 'swap' })

/**
 * Provider của quản trị (admin.components.providers). Payload dựng sẵn <html>/<body> nên không gắn được class của
 * next/font lên đó: đặt biến chữ ở :root, để cả hộp thoại và menu thả (gắn vào body) cũng nhận chữ Plex.
 * --font-body là biến Payload dùng cho mọi chữ của nó.
 */
export function FontVars({ children }: { children?: ReactNode }) {
  const css = `:root{--font-sans:${plexSans.style.fontFamily};--font-mono:${plexMono.style.fontFamily};--font-body:var(--font-sans),system-ui,sans-serif}`
  return (
    <>
      {/* href + precedence: React đưa thẻ style lên <head>, không lặp lại khi provider dựng lại. */}
      <style href="qk-font-vars" precedence="default">
        {css}
      </style>
      {children}
    </>
  )
}
