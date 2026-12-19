import { ImageSquare } from '@phosphor-icons/react/dist/ssr'
import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'

import { AddToCartButton } from '@/components/store/AddToCartButton'
import { getCompareProducts } from '@/lib/data/products'
import { formatVnd } from '@/lib/domain/money'
import { STOCK_LABEL } from '@/lib/domain/stock'
import type { StockStatus } from '@/lib/domain/types'

import styles from './page.module.css'

type SearchParams = Promise<Record<string, string | string[] | undefined>>

export const metadata: Metadata = { title: 'So sánh sản phẩm | Quốc Khánh Computer', robots: { index: false, follow: true } }

/*
 * Rendered in one piece with the page, not streamed into a <Suspense> skeleton. A streamed boundary is still pending
 * when the page hydrates (React 19.2 holds back reveals for up to 300ms to batch them); the cart's context update right
 * after hydration then makes React client-render it, while the server's copy waits, hidden, in `div#S:0` until the
 * batched reveal removes it: two copies of the table in the DOM for a moment. The data is cached, so blocking costs
 * little; `instant = false` allows the route to block instead of showing a fallback.
 */
export const instant = false

const STOCK_CLS: Record<StockStatus, string> = { in_stock: styles.inStock, preorder: styles.preorder, out_of_stock: styles.out }

export default async function ComparePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className={styles.page} data-canvas>
      <Compare searchParams={searchParams} />
    </div>
  )
}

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
                  <span className={`${styles.stock} ${STOCK_CLS[p.stockStatus]}`} data-stock>
                    <span className={styles.dot} aria-hidden="true" />
                    {STOCK_LABEL[p.stockStatus]}
                  </span>
                  <AddToCartButton id={p.id} name={p.name} className={styles.add} stockStatus={p.stockStatus} />
                </th>
              ))}
            </tr>
          </thead>
          {/* One row group per spec. Wide screens: the label is the row header on the left. Phones: it is a full-width
              line above the values instead, so two or three products fit side by side without scrolling. */}
          {labels.map((label) => (
            <tbody key={label}>
              <tr className={styles.labelRow}>
                <th scope="rowgroup" colSpan={products.length}>
                  {label}
                </th>
              </tr>
              <tr>
                <th scope="row" className={styles.label}>
                  {label}
                </th>
                {products.map((p) => (
                  <td key={p.id} className={styles.cell}>
                    {p.specTable.find((r) => r.label === label)?.value || '—'}
                  </td>
                ))}
              </tr>
            </tbody>
          ))}
        </table>
      </div>
    </>
  )
}
