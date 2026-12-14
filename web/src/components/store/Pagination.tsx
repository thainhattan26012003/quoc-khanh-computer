import { CaretLeft, CaretRight } from '@phosphor-icons/react/dist/ssr'
import Link from 'next/link'

import { serializeFilters } from '@/lib/domain/filters'
import type { ListingFilters } from '@/lib/domain/types'

import styles from './Pagination.module.css'

function windowed(current: number, last: number): (number | 'gap')[] {
  const keep = new Set([1, last, current - 1, current, current + 1])
  const out: (number | 'gap')[] = []
  let prev = 0
  for (let n = 1; n <= last; n++) {
    if (!keep.has(n)) continue
    if (n - prev > 1) out.push('gap')
    out.push(n)
    prev = n
  }
  return out
}

export function Pagination({ basePath, filters, totalPages }: { basePath: string; filters: ListingFilters; totalPages: number }) {
  if (totalPages <= 1) return null
  const href = (page: number) => {
    const qs = serializeFilters({ ...filters, page })
    return qs ? `${basePath}?${qs}` : basePath
  }
  const cur = filters.page
  return (
    <nav className={styles.nav} aria-label="Phân trang">
      <ul className={styles.list}>
        <li>
          {cur > 1 ? (
            <Link className={styles.item} href={href(cur - 1)} rel="prev" aria-label="Trang trước">
              <CaretLeft size={16} aria-hidden="true" />
            </Link>
          ) : (
            <span className={`${styles.item} ${styles.disabled}`} aria-hidden="true">
              <CaretLeft size={16} />
            </span>
          )}
        </li>
        {windowed(cur, totalPages).map((n, i) => (
          <li key={n === 'gap' ? `g${i}` : n}>
            {n === 'gap' ? (
              <span className={styles.gap} aria-hidden="true">
                …
              </span>
            ) : (
              <Link className={styles.item} href={href(n)} aria-current={n === cur ? 'page' : undefined} aria-label={`Trang ${n}`}>
                {n}
              </Link>
            )}
          </li>
        ))}
        <li>
          {cur < totalPages ? (
            <Link className={styles.item} href={href(cur + 1)} rel="next" aria-label="Trang sau">
              <CaretRight size={16} aria-hidden="true" />
            </Link>
          ) : (
            <span className={`${styles.item} ${styles.disabled}`} aria-hidden="true">
              <CaretRight size={16} />
            </span>
          )}
        </li>
      </ul>
    </nav>
  )
}
