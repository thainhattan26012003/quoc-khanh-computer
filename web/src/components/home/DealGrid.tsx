import type { CSSProperties } from 'react'

import { ProductCard } from '@/components/store/ProductCard'
import { SaleEndsNote } from '@/components/store/SaleEndsNote'
import type { CardProduct } from '@/lib/domain/types'

import styles from './DealGrid.module.css'

/**
 * "Giá tốt tuần này": the biggest deal as a large card, the next four as normal cards. Wide screens: five deals make a
 * 2×2 big card beside a 2×2 block; fewer make one row with the big card two columns wide (laid out sideways), so no
 * cell stays empty. Narrow screens: the big card takes the full width, the others go two per row.
 */
export function DealGrid({ deals }: { deals: CardProduct[] }) {
  if (deals.length === 0) return null
  const [first, ...rest] = deals
  const full = deals.length >= 5
  const cols = full ? 4 : deals.length + 1
  return (
    <section id="home-deals" className={styles.section} aria-labelledby="home-deals-h">
      <div className={styles.head}>
        <h2 id="home-deals-h" className={styles.h2}>
          Giá tốt tuần này
        </h2>
        <SaleEndsNote iso={first.saleEndsAt} className={styles.lead} />
      </div>
      {/* `dealRow` (global) tells the big card to lay out sideways on wide screens. */}
      <ul className={full ? `${styles.grid} ${styles.full}` : `${styles.grid} dealRow`} style={{ '--cols': cols } as CSSProperties}>
        <li className={styles.big}>
          <ProductCard p={first} variant="big" />
        </li>
        {rest.map((p) => (
          <li key={p.id}>
            <ProductCard p={p} />
          </li>
        ))}
      </ul>
    </section>
  )
}
