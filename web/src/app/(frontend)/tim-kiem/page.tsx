import type { Metadata } from 'next'
import { Suspense } from 'react'

import { ProductCard } from '@/components/store/ProductCard'
import { ZaloButton } from '@/components/store/ZaloButton'
import { getProductsByIds, getSearchItems } from '@/lib/data/products'
import { createSearch } from '@/lib/domain/search'
import { toCard } from '@/lib/domain/types'

import styles from './page.module.css'

type SearchParams = Promise<Record<string, string | string[] | undefined>>

const LIMIT = 60

const readQ = (sp: Record<string, string | string[] | undefined>) => {
  const v = sp.q
  return (Array.isArray(v) ? v[0] : v)?.trim().slice(0, 100) ?? ''
}

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const q = readQ(await searchParams)
  return { title: q ? `Tìm "${q}" | Quốc Khánh Computer` : 'Tìm kiếm | Quốc Khánh Computer', robots: { index: false, follow: true } }
}

async function Results({ searchParams }: { searchParams: SearchParams }) {
  const q = readQ(await searchParams)
  if (!q) {
    return (
      <>
        <h1 className={styles.title}>Tìm kiếm</h1>
        <p className={styles.hint}>Nhấn / hoặc bấm biểu tượng kính lúp để tìm sản phẩm.</p>
      </>
    )
  }
  const hits = createSearch(await getSearchItems())(q, LIMIT)
  const byId = new Map((await getProductsByIds(hits.map((h) => h.id))).map((p) => [p.id, p]))
  const products = hits.flatMap((h) => byId.get(h.id) ?? [])

  return (
    <>
      <h1 className={styles.title}>Kết quả cho “{q}”</h1>
      {products.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>Không tìm thấy sản phẩm</p>
          <p className={styles.hint}>Thử từ khóa ngắn hơn hoặc tên hãng. Hoặc hỏi cửa hàng để được tư vấn.</p>
          <ZaloButton variant="primary" text={`Mình đang tìm "${q}", cần tư vấn.`} />
        </div>
      ) : (
        <>
          <p className={styles.hint}>{products.length} sản phẩm</p>
          <ul className={styles.grid}>
            {products.map((p, i) => (
              <li key={p.id}>
                <ProductCard p={toCard(p)} priority={i < 4} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}

export default function SearchPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className={styles.page} data-canvas>
      <Suspense fallback={<div className={styles.skel} aria-hidden="true" />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
