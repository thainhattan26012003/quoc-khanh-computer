import type { ListingProduct } from './types'

const CHIP_MAX = 24
const VN_TZ = 'Asia/Ho_Chi_Minh'

/** Up to two extra spec chips for a card: spec-table rows whose value the short specs line does not already say. */
export function peekChips(rows: { label: string; value: string }[], shortSpecs: string): string[] {
  const known = shortSpecs.toLowerCase()
  const chips: string[] = []
  for (const { label, value } of rows) {
    if (chips.length === 2) break
    if (known.includes(value.toLowerCase())) continue
    const full = `${label} ${value}`
    if (full.length <= CHIP_MAX) chips.push(full)
    else if (value.length <= CHIP_MAX) chips.push(value)
  }
  return chips
}

export function savingOf(p: Pick<ListingProduct, 'price' | 'compareAtPrice'>): number {
  if (p.price == null || p.compareAtPrice == null) return 0
  const diff = p.compareAtPrice - p.price
  return diff > 0 ? diff : 0
}

/** A real discount on something that can still be ordered: what qualifies for "Giá tốt tuần này". */
export function isDeal(p: Pick<ListingProduct, 'price' | 'compareAtPrice' | 'stockStatus'>): boolean {
  return savingOf(p) > 0 && p.stockStatus !== 'out_of_stock'
}

/** In-stock products with a real discount: biggest saving first, then best sellers. */
export function pickDeals(list: ListingProduct[], n = 5): ListingProduct[] {
  return list
    .filter(isDeal)
    .sort((a, b) => savingOf(b) - savingOf(a) || b.soldCount - a.soldCount)
    .slice(0, n)
}

const vnParts = new Intl.DateTimeFormat('en-CA', { timeZone: VN_TZ, year: 'numeric', month: '2-digit', day: '2-digit' })

function vnDate(d: Date): { key: string; dd: string; mm: string } {
  const get = (t: string) => vnParts.formatToParts(d).find((p) => p.type === t)?.value ?? ''
  const [y, mm, dd] = [get('year'), get('month'), get('day')]
  return { key: `${y}-${mm}-${dd}`, dd, mm }
}

/** "Giá giảm đến hết dd/mm" while the end date (Vietnam calendar day) is today or later, otherwise null. */
export function saleEndsLabel(iso: string | null, now: Date): string | null {
  if (!iso) return null
  const end = new Date(iso)
  if (Number.isNaN(end.getTime())) return null
  const e = vnDate(end)
  return e.key >= vnDate(now).key ? `Giá giảm đến hết ${e.dd}/${e.mm}` : null
}
