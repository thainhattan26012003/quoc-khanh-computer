'use client'

import styles from './Cart.module.css'
import { CartLines } from './CartLines'

export function CartPage() {
  return (
    <div className={styles.page}>
      <h1 className={styles.pageTitle}>Giỏ hàng</h1>
      <CartLines />
    </div>
  )
}
