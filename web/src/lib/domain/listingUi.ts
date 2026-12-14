import { formatVnd } from './money'
import type { FilterDefinition, ListingFilters, ListingProduct } from './types'

/** Card badges, at most two: `-x%` (only when compareAtPrice > price), then Mới, then Hot. */
export function cardBadges(p: Pick<ListingProduct, 'price' | 'compareAtPrice' | 'badges'>): string[] {
  const out: string[] = []
  if (p.price !== null && p.compareAtPrice !== null && p.compareAtPrice > p.price) {
    const pct = Math.round((1 - p.price / p.compareAtPrice) * 100)
    if (pct >= 1) out.push(`-${pct}%`)
  }
  if (p.badges.includes('new')) out.push('Mới')
  if (p.badges.includes('hot')) out.push('Hot')
  return out.slice(0, 2)
}

export const QUICK_PRICE_RANGES: { label: string; min?: number; max?: number }[] = [
  { label: 'Dưới 5 triệu', max: 5_000_000 },
  { label: '5–10 triệu', min: 5_000_000, max: 10_000_000 },
  { label: '10–20 triệu', min: 10_000_000, max: 20_000_000 },
  { label: '20–30 triệu', min: 20_000_000, max: 30_000_000 },
  { label: 'Trên 30 triệu', min: 30_000_000 },
]

export const SORT_OPTIONS = [
  { value: 'best', label: 'Bán chạy' },
  { value: 'price_asc', label: 'Giá tăng dần' },
  { value: 'price_desc', label: 'Giá giảm dần' },
  { value: 'new', label: 'Mới nhất' },
] as const

export type FilterChip = { key: string; label: string; next: ListingFilters }

/** One removable chip per active selection; `next` is the filter state with that selection cleared. */
export function activeChips(f: ListingFilters, ctx: { brandNames: Record<string, string>; defs: FilterDefinition[] }): FilterChip[] {
  const chips: FilterChip[] = []
  for (const b of f.brands) {
    chips.push({ key: `brand:${b}`, label: ctx.brandNames[b] ?? b, next: { ...f, brands: f.brands.filter((x) => x !== b), page: 1 } })
  }
  if (f.priceMin !== undefined || f.priceMax !== undefined) {
    const label =
      f.priceMin !== undefined && f.priceMax !== undefined
        ? `${formatVnd(f.priceMin)} – ${formatVnd(f.priceMax)}`
        : f.priceMin !== undefined
          ? `Từ ${formatVnd(f.priceMin)}`
          : `Đến ${formatVnd(f.priceMax as number)}`
    chips.push({ key: 'price', label, next: { ...f, priceMin: undefined, priceMax: undefined, page: 1 } })
  }
  if (f.inStockOnly) chips.push({ key: 'stock', label: 'Còn hàng', next: { ...f, inStockOnly: false, page: 1 } })
  for (const d of ctx.defs) {
    const v = f.attrs[d.key]
    if (v === undefined) continue
    const without = (): ListingFilters['attrs'] => {
      const { [d.key]: _drop, ...rest } = f.attrs
      return rest
    }
    if (Array.isArray(v)) {
      for (const val of v) {
        const left = v.filter((x) => x !== val)
        const attrs = left.length ? { ...f.attrs, [d.key]: left } : without()
        chips.push({ key: `${d.key}:${val}`, label: `${d.label}: ${val}`, next: { ...f, attrs, page: 1 } })
      }
    } else if (v.min !== undefined || v.max !== undefined) {
      const unit = d.unit ? ` ${d.unit}` : ''
      const range = v.min !== undefined && v.max !== undefined ? `${v.min}–${v.max}` : v.min !== undefined ? `từ ${v.min}` : `đến ${v.max}`
      chips.push({ key: d.key, label: `${d.label}: ${range}${unit}`, next: { ...f, attrs: without(), page: 1 } })
    }
  }
  return chips
}

export type Facet = Pick<ListingProduct, 'brand' | 'price' | 'stockStatus' | 'attrs'>

/** The minimum the client needs to count matches: no names, images or slugs, and only the attrs a filter can use. */
export function projectFacets(products: ListingProduct[], defs: FilterDefinition[]): Facet[] {
  return products.map((p) => {
    const attrs: Facet['attrs'] = {}
    for (const d of defs) if (p.attrs[d.key] !== undefined) attrs[d.key] = p.attrs[d.key]
    return { brand: p.brand, price: p.price, stockStatus: p.stockStatus, attrs }
  })
}
