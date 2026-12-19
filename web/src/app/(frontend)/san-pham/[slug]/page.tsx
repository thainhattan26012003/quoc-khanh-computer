import { ArrowsClockwise, CaretRight, CreditCard, ShieldCheck, Truck, Wallet } from '@phosphor-icons/react/dist/ssr'
import { RichText } from '@payloadcms/richtext-lexical/react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { safeDecode } from '@/lib/domain/text'

import { BuyBox } from '@/components/store/BuyBox'
import { Gallery } from '@/components/store/Gallery'
import { ProductCard } from '@/components/store/ProductCard'
import { RecordView } from '@/components/store/RecordView'
import { SaleEndsNote } from '@/components/store/SaleEndsNote'
import { SpecTable } from '@/components/store/SpecTable'
import { categoryHref } from '@/lib/categoryPath'
import { getCategoryTree, type CategoryNode } from '@/lib/data/categories'
import { getListingProducts, getProductBySlug, getSearchItems, productImageUrls } from '@/lib/data/products'
import { getSettings } from '@/lib/data/settings'
import { savingOf } from '@/lib/domain/effects'
import { formatVnd } from '@/lib/domain/money'
import { buildProductJsonLd, serializeJsonLd } from '@/lib/domain/productJsonLd'
import { getStockStatus, STOCK_LABEL } from '@/lib/domain/stock'
import { toCard, type StockStatus } from '@/lib/domain/types'
import type { Product } from '@/payload-types'

import styles from './page.module.css'

export const instant = false

type Params = Promise<{ slug: string }>

const SITE = 'Quốc Khánh Computer'
const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? '').replace(/\/+$/, '') || null

export async function generateStaticParams() {
  const items = await getSearchItems()
  const out = items.filter((i) => i.slug).map((i) => ({ slug: i.slug }))
  return out.length ? out : [{ slug: '_' }]
}

async function load(params: Params) {
  const { slug } = await params
  const decoded = safeDecode(slug)
  const product = decoded === null ? null : await getProductBySlug(decoded)
  if (!product) notFound()
  return product
}

const obj = <T extends object>(v: unknown): T | null => (v && typeof v === 'object' ? (v as T) : null)

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const p = await load(params)
  const images = productImageUrls(p)
  const description = p.shortSpecs || undefined
  return {
    title: `${p.name} | ${SITE}`,
    description,
    openGraph: { title: p.name, description, type: 'website', ...(images[0] ? { images: [images[0]] } : {}) },
    alternates: { canonical: `/san-pham/${p.slug}` },
  }
}

const STOCK: Record<StockStatus, { label: string; cls: string }> = {
  in_stock: { label: STOCK_LABEL.in_stock, cls: styles.inStock },
  preorder: { label: STOCK_LABEL.preorder, cls: styles.preorder },
  out_of_stock: { label: STOCK_LABEL.out_of_stock, cls: styles.out },
}

function crumbsFor(tree: CategoryNode[], id: string): CategoryNode[] {
  for (const n of tree) {
    if (n.id === id) return [n]
    const sub = crumbsFor(n.children, id)
    if (sub.length) return [n, ...sub]
  }
  return []
}

function hasRichText(d: Product['description']): d is NonNullable<Product['description']> {
  const children = (d as { root?: { children?: unknown[] } } | null | undefined)?.root?.children
  return Array.isArray(children) && /"text":"[^"]/.test(JSON.stringify(children))
}

export default async function ProductPage({ params }: { params: Params }) {
  const p = await load(params)
  const cat = obj<{ id: number | string; name: string; slug?: string | null }>(p.category)
  const [tree, settings, related] = await Promise.all([
    getCategoryTree(),
    getSettings(),
    cat?.slug ? getListingProducts(cat.slug) : Promise.resolve([]),
  ])

  const stockStatus = getStockStatus({ stockQty: p.stockQty ?? 0, allowPreorder: Boolean(p.allowPreorder) })
  const price = p.contactForPrice ? null : (p.price ?? null)
  const compare = price !== null && p.compareAtPrice != null && p.compareAtPrice > price ? p.compareAtPrice : null
  const saving = savingOf({ price, compareAtPrice: compare })
  const images = productImageUrls(p)
  const brand = obj<{ name?: string }>(p.brand)?.name ?? null
  const rows = p.specTable ?? []
  const path = `/san-pham/${p.slug}`
  const crumbs = cat ? crumbsFor(tree, String(cat.id)) : []
  const stock = STOCK[stockStatus]
  const others = related.filter((r) => r.id !== String(p.id)).slice(0, 4)

  const jsonLd = buildProductJsonLd({
    name: p.name,
    sku: p.sku,
    brand,
    images: images.map((src) => (src.startsWith('http') || !siteUrl ? src : `${siteUrl}${src}`)),
    description: p.shortSpecs || null,
    price,
    stockStatus,
    url: `${siteUrl ?? ''}${path}`,
  })

  return (
    <div className={styles.page}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <nav className={styles.crumbs} aria-label="Đường dẫn">
        <ol>
          <li>
            <Link href="/">Trang chủ</Link>
          </li>
          {crumbs.map((c) => (
            <li key={c.id}>
              <CaretRight size={12} aria-hidden="true" />
              <Link href={categoryHref(c, tree)}>{c.name}</Link>
            </li>
          ))}
          <li>
            <CaretRight size={12} aria-hidden="true" />
            <span aria-current="page">{p.name}</span>
          </li>
        </ol>
      </nav>

      <div className={styles.top}>
        <Gallery images={images} name={p.name} />
        <div className={styles.info}>
          <h1 className={styles.name}>{p.name}</h1>
          <p className={styles.meta}>
            <span>
              Mã: <span className={styles.mono}>{p.sku}</span>
            </span>
            {brand ? <span>Hãng: {brand}</span> : null}
          </p>
          <div className={styles.priceBox} data-testid="price-box">
            <div className={styles.priceRow}>
              {price === null ? (
                <span className={styles.contact}>Liên hệ báo giá</span>
              ) : (
                <>
                  <span className={`${styles.price} ${compare !== null ? styles.onSale : ''}`}>{formatVnd(price)}</span>
                  {compare !== null ? <s className={styles.compare}>{formatVnd(compare)}</s> : null}
                </>
              )}
            </div>
            <div className={styles.facts}>
              {saving > 0 ? <span className={styles.save}>Tiết kiệm {formatVnd(saving)}</span> : null}
              <p className={`${styles.stock} ${stock.cls}`}>
                <span className={styles.dot} aria-hidden="true" />
                {stock.label}
                {stockStatus === 'preorder' && p.preorderDays ? ` · giao sau khoảng ${p.preorderDays} ngày` : ''}
              </p>
            </div>
            {/* Worked out in the browser (this page is cached): only for a real discount. */}
            {saving > 0 ? <SaleEndsNote iso={p.saleEndsAt ?? null} /> : null}
          </div>
          {rows.length > 0 ? (
            <ul className={styles.keySpecs} aria-label="Thông số chính">
              {rows.slice(0, 5).map((r, i) => (
                <li key={`${r.label}-${i}`}>
                  <span className={styles.mono}>{r.label}</span>
                  <span>{r.value}</span>
                </li>
              ))}
            </ul>
          ) : null}
          <BuyBox
            id={String(p.id)}
            name={p.name}
            price={price}
            onSale={compare !== null}
            stockStatus={stockStatus}
            image={images[0] ?? null}
            path={path}
            siteUrl={siteUrl}
          />
          <ul className={styles.service} aria-label="Dịch vụ">
            <li>
              <Truck size={20} aria-hidden="true" /> Giao và lắp đặt tận nơi trong nội thành Đà Nẵng
            </li>
            {p.warrantyMonths ? (
              <li>
                <ShieldCheck size={20} aria-hidden="true" />
                <Link href="/chinh-sach/bao-hanh">Bảo hành {p.warrantyMonths} tháng</Link>
              </li>
            ) : null}
            <li>
              <ArrowsClockwise size={20} aria-hidden="true" />
              <Link href="/chinh-sach/doi-tra">Đổi trả theo chính sách</Link>
            </li>
            <li>
              <Wallet size={20} aria-hidden="true" /> Thanh toán khi nhận hàng hoặc chuyển khoản
            </li>
            {settings.installmentEnabled ? (
              <li>
                <CreditCard size={20} aria-hidden="true" /> Hỗ trợ mua trả góp, hỏi cửa hàng để biết điều kiện
              </li>
            ) : null}
          </ul>
        </div>
      </div>

      {rows.length > 0 ? (
        <section className={styles.section} aria-labelledby="spec-h">
          <h2 id="spec-h" className={styles.h2}>
            Thông số kỹ thuật
          </h2>
          <SpecTable rows={rows} />
        </section>
      ) : null}

      {hasRichText(p.description) ? (
        <section className={styles.section} aria-labelledby="desc-h">
          <h2 id="desc-h" className={styles.h2}>
            Mô tả sản phẩm
          </h2>
          <div className={styles.prose}>
            <RichText data={p.description} />
          </div>
        </section>
      ) : null}

      {others.length > 0 ? (
        <section className={styles.section} aria-labelledby="rel-h">
          <h2 id="rel-h" className={styles.h2}>
            Sản phẩm liên quan
          </h2>
          <ul className={styles.grid}>
            {others.map((r) => (
              <li key={r.id}>
                {/* No compare tray on product pages (CompareTray), so no compare tick either. */}
                <ProductCard p={toCard(r)} compare={false} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <RecordView id={String(p.id)} />
    </div>
  )
}
