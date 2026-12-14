'use client'

import { useState } from 'react'

import type { ListingProduct } from '@/lib/domain/types'

import { ProductCard } from '../store/ProductCard'
import styles from './FeaturedTabs.module.css'

/** Best sellers / new arrivals: a plain toggle, nothing rotates by itself. */
export function FeaturedTabs({ best, fresh }: { best: ListingProduct[]; fresh: ListingProduct[] }) {
  const [tab, setTab] = useState<'best' | 'new'>('best')
  const list = tab === 'best' ? best : fresh
  return (
    <>
      <div className={styles.tabs} role="group" aria-label="Loại sản phẩm">
        <button type="button" className={`${styles.tab} ${tab === 'best' ? styles.on : ''}`} aria-pressed={tab === 'best'} onClick={() => setTab('best')}>
          Bán chạy
        </button>
        <button type="button" className={`${styles.tab} ${tab === 'new' ? styles.on : ''}`} aria-pressed={tab === 'new'} onClick={() => setTab('new')}>
          Mới về
        </button>
      </div>
      <ul className={styles.grid}>
        {list.map((p) => (
          <li key={p.id}>
            <ProductCard p={p} />
          </li>
        ))}
      </ul>
    </>
  )
}
