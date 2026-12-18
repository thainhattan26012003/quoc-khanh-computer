import { ImageSquare } from '@phosphor-icons/react/dist/ssr'
import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { Suspense } from 'react'

import { AddToCartButton } from '@/components/store/AddToCartButton'
import { getCompareProducts } from '@/lib/data/products'
import { formatVnd } from '@/lib/domain/money'

import styles from './page.module.css'

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export const metadata: Metadata = { title: 'So sánh sản phẩm | Quốc Khánh Computer', robots: { index: false, follow: true } }

async function Compare({ searchParams }: { searchParams: SearchParams }) {
  const raw = (await searchParams).ids
  const ids = (Array.isArray(raw) ? raw[0] : raw)?.slice(0, 200).split(',') ?? []
  const products = await getCompareProducts(ids)

  if (products.length === 0) {
    return (
      <div className={styles.empty}>
        <h1 className={styles.title}>So sánh sản phẩm</h1>
        <p className={styles.emptyTitle}>Chưa có sản phẩm để so sánh</p>
        <Link className={styles.back} href="/">
          Về trang chủ
        </Link>
      </div>
    )
  }

  const labels: string[] = []
  for (const p of products) for (const r of p.specTable) if (!labels.includes(r.label)) labels.push(r.label)

  return (
    <>
      <h1 className={styles.title}>So sánh sản phẩm</h1>
      <div className={styles.scroll}>
        <table className={styles.table} data-testid="compare-table">
          <thead>
            <tr>
              <td className={styles.corner} />
              {products.map((p) => (
                <th key={p.id} scope="col" className={styles.col} data-testid="compare-col">
                  <div className={styles.media}>
                    {p.image ? (
                      <Image className={styles.img} src={p.image} alt="" fill sizes="180px" />
                    ) : (
                      <span className={styles.placeholder} aria-hidden="true">
                        <ImageSquare size={40} weight="light" />
                      </span>
                    )}
                  </div>
                  <Link className={styles.name} href={`/san-pham/${p.slug}`}>
                    {p.name}
                  </Link>
                  <span className={styles.price}>{p.price === null ? 'Liên hệ báo giá' : formatVnd(p.price)}</span>
                  <AddToCartButton id={p.id} name={p.name} className={styles.add} disabled={p.stockStatus === 'out_of_stock'} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {labels.map((label) => (
              <tr key={label}>
                <th scope="row" className={styles.label}>
                  {label}
                </th>
                {products.map((p) => (
                  <td key={p.id} className={styles.cell}>
                    {p.specTable.find((r) => r.label === label)?.value || '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

export default function ComparePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className={styles.page} data-canvas>
      <Suspense fallback={<div className={styles.skel} aria-hidden="true" />}>
        <Compare searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
