import { CaretLeft, CaretRight } from '@phosphor-icons/react/dist/ssr'
import Link from 'next/link'

import { qty } from './fmt'
import styles from './Pagination.module.css'

/**
 * Phân trang bằng liên kết thật: "Trang 2 / 9 · 214 phiếu". `unit` là danh từ đếm (mặc định "dòng").
 * Trang ngoài khoảng được kẹp về trang đầu/cuối khi hiển thị.
 */
export function Pagination({ page, pageSize, total, hrefFor, unit = 'dòng' }: { page: number; pageSize: number; total: number; hrefFor: (p: number) => string; unit?: string }) {
  const pages = Math.max(1, Math.ceil(Math.max(0, total) / Math.max(1, pageSize)))
  const cur = Math.min(Math.max(1, Math.floor(page) || 1), pages)
  return (
    <nav className={styles.pager} aria-label="Phân trang">
      <span>
        Trang {qty(cur)} / {qty(pages)} · {qty(total)} {unit}
      </span>
      <span className={styles.nav}>
        {cur > 1 ? (
          <Link href={hrefFor(cur - 1)} className={styles.step} aria-label="Trang trước" rel="prev">
            <CaretLeft aria-hidden="true" />
          </Link>
        ) : (
          <span className={styles.step} aria-disabled="true" role="link" aria-label="Trang trước">
            <CaretLeft aria-hidden="true" />
          </span>
        )}
        {cur < pages ? (
          <Link href={hrefFor(cur + 1)} className={styles.step} aria-label="Trang sau" rel="next">
            <CaretRight aria-hidden="true" />
          </Link>
        ) : (
          <span className={styles.step} aria-disabled="true" role="link" aria-label="Trang sau">
            <CaretRight aria-hidden="true" />
          </span>
        )}
      </span>
    </nav>
  )
}
