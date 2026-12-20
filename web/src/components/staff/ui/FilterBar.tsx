import Link from 'next/link'
import type { ReactNode } from 'react'

import { Button } from './Button'
import styles from './FilterBar.module.css'

/**
 * Thanh lọc: `<form method="get">` thuần, đổi lọc không cần JS. `children` là các ô lọc (giữ lại tham số khác bằng
 * `<input type="hidden">`). `active` > 0 thì hiện "Xóa lọc (n)" dẫn tới `resetHref`.
 */
export function FilterBar({ children, resetHref, active }: { children: ReactNode; resetHref: string; active: number }) {
  return (
    <form method="get" className={styles.bar} role="search" aria-label="Lọc">
      {children}
      <div className={styles.actions}>
        <Button type="submit">Lọc</Button>
        {active > 0 && (
          <Link href={resetHref} className={styles.reset}>
            Xóa lọc ({active})
          </Link>
        )}
      </div>
    </form>
  )
}
