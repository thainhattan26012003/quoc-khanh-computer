import type { CSSProperties } from 'react'

import { ProductCard } from '@/components/store/ProductCard'
import { SaleEndsNote } from '@/components/store/SaleEndsNote'
import { dealGridLayout, sharedSaleEnd } from '@/lib/domain/effects'
import type { CardProduct } from '@/lib/domain/types'

import styles from './DealGrid.module.css'

/**
 * "Giá tốt tuần này": the biggest deal as a large card, the next four as normal cards, laid out by `dealGridLayout`
 * (no empty cell for 1–5 deals at any width). The heading only carries a sale end date that every deal shares; each
 * big card shows its own.
 */
export function DealGrid({ deals }: { deals: CardProduct[] }) {
  const shown = deals.slice(0, 5)
  const layout = dealGridLayout(shown.length)
  if (!layout) return null
  const [first, ...rest] = shown
  const classes = [styles.grid, layout.row ? 'dealRow' : styles.full, layout.narrowFull ? '' : 'dealCell'].filter(Boolean).join(' ')
  return (
    <section id="home-deals" className={styles.section} aria-labelledby="home-deals-h">
      <div className={styles.head}>
        <h2 id="home-deals-h" className={styles.h2}>
          Giá tốt tuần này
        </h2>
        <SaleEndsNote iso={sharedSaleEnd(shown)} className={styles.lead} />
      </div>
      {/* Global classes for the big card: `dealRow`, sideways on wide screens; `dealCell`, one cell wide on narrow ones. */}
      <ul className={classes} style={{ '--cols': layout.cols } as CSSProperties}>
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
