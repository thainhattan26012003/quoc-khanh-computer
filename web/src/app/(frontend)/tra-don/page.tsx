import type { Metadata } from 'next'

import { LookupForm } from '@/components/store/LookupForm'
import styles from '@/components/store/Checkout.module.css'

export const metadata: Metadata = { title: 'Tra cứu đơn hàng | Quốc Khánh Computer', robots: { index: false, follow: false } }

export default function Page() {
  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Tra cứu đơn hàng</h1>
      <p className={styles.lead}>Nhập số điện thoại đã đặt hàng và mã đơn để xem trạng thái.</p>
      <LookupForm />
    </div>
  )
}
