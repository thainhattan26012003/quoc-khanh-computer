import { IBM_Plex_Mono, IBM_Plex_Sans } from 'next/font/google'
import type { ReactNode } from 'react'

import '@/styles/tokens.css'

const plexSans = IBM_Plex_Sans({
  weight: ['400', '500', '600'],
  subsets: ['latin', 'vietnamese'],
  variable: '--font-sans',
  display: 'swap',
})

const plexMono = IBM_Plex_Mono({
  weight: ['400', '500'],
  subsets: ['latin', 'vietnamese'],
  variable: '--font-mono',
  display: 'swap',
})

export const metadata = { robots: { index: false, follow: false } }

/**
 * Root layout of the print pages (/nhanh/in/*): a white page with only the sheet and its "In" button, no store
 * header, footer or bottom bar. A separate root layout, so moving between it and the shop is a full page load.
 */
export default function PrintLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="vi"
      className={`${plexSans.variable} ${plexMono.variable}`}
      style={{ fontFamily: 'var(--font-sans), system-ui, sans-serif', background: 'var(--c-bg)', color: 'var(--c-ink)', WebkitFontSmoothing: 'antialiased' }}
    >
      <body style={{ margin: 0, lineHeight: 1.55 }}>
        <main id="main" style={{ padding: 16 }}>
          {children}
        </main>
      </body>
    </html>
  )
}
