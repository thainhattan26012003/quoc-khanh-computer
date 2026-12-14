import type { Metadata } from 'next'

import { CheckoutForm } from '@/components/store/CheckoutForm'

export const metadata: Metadata = { title: 'Đặt hàng | Quốc Khánh Computer', robots: { index: false, follow: false } }

export default function Page() {
  return <CheckoutForm />
}
