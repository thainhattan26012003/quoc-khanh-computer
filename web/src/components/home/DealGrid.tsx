import type { CSSProperties } from 'react'

import { ProductCard } from '@/components/store/ProductCard'
import { SaleEndsNote } from '@/components/store/SaleEndsNote'
import { dealGridLayout } from '@/lib/domain/effects'
import type { CardProduct } from '@/lib/domain/types'

import styles from './DealGrid.module.css'

/**
 * "Giá tốt tuần này": the biggest deal as a large card, the next four as normal cards. Wide screens follow
 * `dealGridLayout` (no empty cell for 1–5 deals); narrow screens: the big card full width, the others two per row.
 */
export function DealGrid({ deals }: { deals: CardProduct[] }) {
  const shown = deals.slice(0, 5)
  const layout = dealGridLayout(shown.length)
  if (!layout) return null
  const [first, ...rest] = shown
  return (
    <section id="home-deals" className={styles.section} aria-labelledby="home-deals-h">
      <div className={styles.head}>
        <h2 id="home-deals-h" className={styles.h2}>
          Giá tốt tuần này
        </h2>
        <SaleEndsNote iso={first.saleEndsAt} className={styles.lead} />
      </div>
      {/* `dealRow` (global) tells the big card to lay out sideways on wide screens. */}
      <ul className={layout.row ? `${styles.grid} dealRow` : `${styles.grid} ${styles.full}`} style={{ '--cols': layout.cols } as CSSProperties}>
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
