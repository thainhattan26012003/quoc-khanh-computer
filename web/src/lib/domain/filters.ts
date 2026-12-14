import type { FilterDefinition, ListingFilters, ListingProduct } from './types'

export const PAGE_SIZE = 24

const SORTS: ListingFilters['sort'][] = ['best', 'price_asc', 'price_desc', 'new']
const NUM = /^\d+(\.\d+)?$/

const num = (s: string): number | undefined => (NUM.test(s) ? Number(s) : undefined)

function parseRange(raw: string): { min?: number; max?: number } | undefined {
  const i = raw.indexOf('-')
  if (i < 0) return undefined
  const min = num(raw.slice(0, i))
  const max = num(raw.slice(i + 1))
  if (min === undefined && max === undefined) return undefined
  return { ...(min !== undefined && { min }), ...(max !== undefined && { max }) }
}

const list = (raw: string): string[] => raw.split(',').filter(Boolean)

export function parseFilters(sp: URLSearchParams, defs: FilterDefinition[]): ListingFilters {
  const f: ListingFilters = { brands: list(sp.get('brand') ?? ''), inStockOnly: sp.get('stock') === '1', attrs: {}, sort: 'best', page: 1 }
  const price = parseRange(sp.get('price') ?? '')
  if (price) {
    f.priceMin = price.min
    f.priceMax = price.max
  }
  for (const d of defs) {
    const raw = sp.get(d.key)
    if (raw === null) continue
    if (d.kind === 'enum') {
      const vals = list(raw)
      if (vals.length) f.attrs[d.key] = vals
    } else {
      const r = parseRange(raw)
      if (r) f.attrs[d.key] = r
    }
  }
  const sort = sp.get('sort') as ListingFilters['sort'] | null
  if (sort && SORTS.includes(sort)) f.sort = sort
  const page = Number(sp.get('page'))
  if (Number.isInteger(page) && page >= 1) f.page = page
  return f
}

const enc = (n: number | undefined) => (n === undefined ? '' : String(n))
const range = (min?: number, max?: number) => `${enc(min)}-${enc(max)}`

export function serializeFilters(f: ListingFilters): string {
  const parts: string[] = []
  if (f.brands.length) parts.push(`brand=${f.brands.map(encodeURIComponent).join(',')}`)
  if (f.priceMin !== undefined || f.priceMax !== undefined) parts.push(`price=${range(f.priceMin, f.priceMax)}`)
  if (f.inStockOnly) parts.push('stock=1')
  for (const key of Object.keys(f.attrs).sort()) {
    const v = f.attrs[key]
    if (Array.isArray(v)) {
      if (v.length) parts.push(`${key}=${v.map(encodeURIComponent).join(',')}`)
    } else if (v.min !== undefined || v.max !== undefined) {
      parts.push(`${key}=${range(v.min, v.max)}`)
    }
  }
  if (f.sort !== 'best') parts.push(`sort=${f.sort}`)
  if (f.page > 1) parts.push(`page=${f.page}`)
  return parts.join('&')
}

type Facet = Pick<ListingProduct, 'brand' | 'price' | 'stockStatus' | 'attrs'>

function matches(p: Facet, f: ListingFilters): boolean {
  if (f.brands.length && !f.brands.includes(p.brand)) return false
  if (p.price !== null) {
    if (f.priceMin !== undefined && p.price < f.priceMin) return false
    if (f.priceMax !== undefined && p.price > f.priceMax) return false
  }
  if (f.inStockOnly && p.stockStatus !== 'in_stock') return false
  for (const [key, cond] of Object.entries(f.attrs)) {
    const v = p.attrs[key]
    if (Array.isArray(cond)) {
      if (cond.length && (v === undefined || !cond.includes(String(v)))) return false
    } else if (cond.min !== undefined || cond.max !== undefined) {
      if (typeof v !== 'number') return false
      if (cond.min !== undefined && v < cond.min) return false
      if (cond.max !== undefined && v > cond.max) return false
    }
  }
  return true
}

const byName = (a: ListingProduct, b: ListingProduct) => a.name.localeCompare(b.name, 'vi')

function compare(sort: ListingFilters['sort']): (a: ListingProduct, b: ListingProduct) => number {
  switch (sort) {
    case 'best':
      return (a, b) => b.soldCount - a.soldCount || byName(a, b)
    case 'new':
      return (a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0) || byName(a, b)
    default: {
      const dir = sort === 'price_asc' ? 1 : -1
      return (a, b) => {
        if (a.price === null || b.price === null) return a.price === b.price ? byName(a, b) : a.price === null ? 1 : -1
        return (a.price - b.price) * dir || byName(a, b)
      }
    }
  }
}

export function applyFilters(ps: ListingProduct[], f: ListingFilters): { items: ListingProduct[]; total: number } {
  const filtered = ps.filter((p) => matches(p, f)).sort(compare(f.sort))
  const start = (Math.max(1, f.page) - 1) * PAGE_SIZE
  return { items: filtered.slice(start, start + PAGE_SIZE), total: filtered.length }
}

/** Number of products matching the filters, ignoring sort and page (live count in the mobile sheet). */
export function countMatches(ps: Facet[], f: ListingFilters): number {
  return ps.reduce((n, p) => (matches(p, f) ? n + 1 : n), 0)
}
