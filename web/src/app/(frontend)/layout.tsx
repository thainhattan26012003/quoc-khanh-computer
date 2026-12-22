import { IBM_Plex_Mono, IBM_Plex_Sans } from 'next/font/google'
import React from 'react'

import { BottomBar } from '@/components/store/BottomBar'
import { CartDrawer } from '@/components/store/CartDrawer'
import { CartProvider } from '@/components/store/CartProvider'
import { ChatLauncher } from '@/components/store/chat/ChatLauncher'
import { CompareTray } from '@/components/store/CompareTray'
import { Footer } from '@/components/store/Footer'
import { Header } from '@/components/store/Header'
import { SearchPopover } from '@/components/store/SearchPopover'
import { StoreSettingsProvider } from '@/components/store/StoreSettings'
import { Toaster } from '@/components/store/Toaster'
import { TopStrip } from '@/components/store/TopStrip'
import { getCategoryTree } from '@/lib/data/categories'
import { flattenCategories } from '@/lib/domain/searchCategories'
import { getPolicyLinks, getSettings } from '@/lib/data/settings'

import '@/styles/tokens.css'
import './styles.css'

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

export const metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  description: 'Cửa hàng máy tính',
  title: 'Cửa hàng máy tính',
}

export default async function RootLayout(props: { children: React.ReactNode }) {
  const { children } = props
  const [settings, tree, policies] = await Promise.all([getSettings(), getCategoryTree(), getPolicyLinks()])

  return (
    <html lang="vi" suppressHydrationWarning className={`${plexSans.variable} ${plexMono.variable}`}>
      <body>
        <StoreSettingsProvider
          value={{ zaloPhone: settings.zaloPhone, zaloGreeting: settings.zaloGreeting, ownerDisplayName: settings.ownerDisplayName }}
        >
          <CartProvider>
            <a className="skip-link" href="#main">
              Bỏ qua tới nội dung chính
            </a>
            <TopStrip openingHours={settings.openingHours} hotline={settings.hotline} />
            <Header tree={tree} />
            <main id="main" tabIndex={-1}>
              {children}
            </main>
            <Footer settings={settings} policies={policies} />
            <BottomBar tree={tree} />
            <CartDrawer />
            <CompareTray />
            <SearchPopover categories={flattenCategories(tree)} />
            <Toaster />
            {settings.webChatEnabled ? <ChatLauncher /> : null}
          </CartProvider>
        </StoreSettingsProvider>
      </body>
    </html>
  )
}
