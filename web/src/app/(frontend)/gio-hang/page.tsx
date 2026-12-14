import type { Metadata } from 'next'

import { CartPage } from '@/components/store/CartPage'

export const metadata: Metadata = { title: 'Giỏ hàng | Quốc Khánh Computer', robots: { index: false, follow: false } }

export default function Page() {
  return <CartPage />
}
