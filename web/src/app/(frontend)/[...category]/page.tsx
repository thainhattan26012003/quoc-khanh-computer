import { CaretRight } from '@phosphor-icons/react/dist/ssr'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { safeDecode } from '@/lib/domain/text'
import { Suspense } from 'react'

import { ListingEmpty } from '@/components/store/ListingEmpty'
import { ListingShell } from '@/components/store/ListingShell'
import { Pagination } from '@/components/store/Pagination'
import { ProductCard } from '@/components/store/ProductCard'
import { ThemeScript } from '@/components/store/ThemeScript'
import { categoryHref, findCategoryChain, leafFilterDefs } from '@/lib/categoryPath'
import { getCategoryTree, type CategoryNode } from '@/lib/data/categories'
import { getBrandNames, getListingProducts } from '@/lib/data/products'
import { applyFilters, PAGE_SIZE, parseFilters } from '@/lib/domain/filters'
import { projectFacets } from '@/lib/domain/listingUi'
import { toCard } from '@/lib/domain/types'

import styles from './page.module.css'

// An unknown slug chain must answer 404 before streaming starts, so `params` is read outside Suspense.
// Known chains are prerendered by generateStaticParams; this opts out of the dev-only instant-shell check.
export const instant = false

type Params = Promise<{ category: string[] }>
type SearchParams = Promise<Record<string, string | string[] | undefined>>

/** Every category URL known at build time; unknown chains render on demand and 404 in the page. */
export async function generateStaticParams() {
  const tree = await getCategoryTree()
  const out: { category: string[] }[] = []
  const walk = (nodes: CategoryNode[], prefix: string[]) => {
    for (const n of nodes) {
      out.push({ category: [...prefix, n.slug] })
      walk(n.children, [...prefix, n.slug])
    }
  }
  walk(tree, [])
  return out.length ? out : [{ category: ['laptop'] }]
}

async function resolve(params: Params) {
  const { category } = await params
  const slugs = category.map((s) => safeDecode(s))
  if (slugs.some((s) => s === null)) notFound()
  const tree = await getCategoryTree()
  const chain = findCategoryChain(tree, slugs as string[])
  if (!chain) notFound()
  return { tree, chain, cat: chain[chain.length - 1] }
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { cat, tree } = await resolve(params)
  // Filtered, sorted and paged views are the same listing: point them all at the plain category URL.
  return { title: `${cat.name} | Quốc Khánh Computer`, alternates: { canonical: categoryHref(cat, tree) } }
}

function toURLSearchParams(sp: Record<string, string | string[] | undefined>): URLSearchParams {
  const u = new URLSearchParams()
  for (const [k, v] of Object.entries(sp)) {
    if (typeof v === 'string') u.set(k, v)
    else if (Array.isArray(v) && v.length) u.set(k, v[0])
  }
  return u
}

function countBy<T>(items: T[], key: (t: T) => string | null): Map<string, number> {
  const m = new Map<string, number>()
  for (const it of items) {
    const k = key(it)
    if (k) m.set(k, (m.get(k) ?? 0) + 1)
  }
  return m
}

async function Results({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ tree, chain, cat }, sp] = await Promise.all([resolve(params), searchParams])
  const [products, brandNames] = await Promise.all([getListingProducts(cat.slug), getBrandNames()])
  const defs = leafFilterDefs(cat)
  const parsed = parseFilters(toURLSearchParams(sp), defs)

  let { items, total } = applyFilters(products, parsed)
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const filters = { ...parsed, page: Math.min(parsed.page, totalPages) }
  if (filters.page !== parsed.page) ({ items, total } = applyFilters(products, filters))

  const model = {
    defs,
    brands: [...countBy(products, (p) => p.brand || null)]
      .map(([slug, count]) => ({ slug, name: brandNames[slug] ?? slug, count }))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi')),
    enumOptions: Object.fromEntries(
      defs
        .filter((d) => d.kind === 'enum')
        .map((d) => [
          d.key,
          [...countBy(products, (p) => (p.attrs[d.key] === undefined ? null : String(p.attrs[d.key])))]
            .map(([value, count]) => ({ value, count }))
            .sort((a, b) => a.value.localeCompare(b.value, 'vi', { numeric: true })),
        ]),
    ),
  }
  const basePath = categoryHref(cat, tree)
  const filtered = Object.keys(parsed.attrs).length > 0 || parsed.brands.length > 0 || parsed.inStockOnly || parsed.priceMin !== undefined || parsed.priceMax !== undefined

  return (
    <>
      <nav className={styles.crumbs} aria-label="Đường dẫn">
        <ol>
          <li>
            <Link href="/">Trang chủ</Link>
          </li>
          {chain.map((c, i) => (
            <li key={c.id}>
              <CaretRight size={12} aria-hidden="true" />
              {i === chain.length - 1 ? (
                <span aria-current="page">{c.name}</span>
              ) : (
                <Link href={categoryHref(c, tree)}>{c.name}</Link>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <h1 className={styles.title}>{cat.name}</h1>
      <ListingShell model={model} brandNames={brandNames} facets={projectFacets(products, defs)} filters={filters} total={total}>
        {items.length === 0 ? (
          <ListingEmpty categoryName={cat.name} filtered={filtered} />
        ) : (
          <>
            <ul className={styles.grid}>
              {items.map((p, i) => (
                <li key={p.id}>
                  <ProductCard p={toCard(p)} priority={i < 4} />
                </li>
              ))}
            </ul>
            <Pagination basePath={basePath} filters={filters} totalPages={totalPages} />
          </>
        )}
      </ListingShell>
    </>
  )
}

function Skeleton() {
  return (
    <div aria-hidden="true">
      <div className={styles.skelTitle} />
      <ul className={styles.grid}>
        {Array.from({ length: 8 }, (_, i) => (
          <li key={i} className={styles.skelCard} />
        ))}
      </ul>
    </div>
  )
}

export default async function CategoryPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  // Resolve first, outside Suspense: an unknown chain must answer 404 before streaming starts.
  const { cat } = await resolve(params)
  return (
    <>
      {/* Outside Suspense so it is in the first flushed HTML and a dark category never paints light first. */}
      <ThemeScript theme={cat.theme} />
      <Suspense fallback={<Skeleton />}>
        <Results params={params} searchParams={searchParams} />
      </Suspense>
    </>
  )
}
