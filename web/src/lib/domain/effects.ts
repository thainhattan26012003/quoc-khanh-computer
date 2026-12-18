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

/**
 * Wide-screen layout of the home deals grid (DealGrid shows at most 5). Five deals: 4 columns, the big card 2×2 beside
 * a 2×2 block. One to four: a single row of n + 1 columns, the big card two columns wide (laid out sideways). Every
 * cell is filled either way. No deals: null, the section is left out.
 */
export function dealGridLayout(n: number): { cols: number; row: boolean } | null {
  if (n <= 0) return null
  return n >= 5 ? { cols: 4, row: false } : { cols: n + 1, row: true }
}

export type BentoLayout = 'full' | 'pair' | 'noBig'

/**
 * Hero bento for the tiles that have data: deal + both small tiles ('full'), deal + one ('pair', both full height), the
 * two small ones only ('noBig', stacked). Fewer than two tiles: null, the page keeps its photo frame.
 */
export function bentoLayout(has: { deal: boolean; build: boolean; gear: boolean }): BentoLayout | null {
  const smalls = Number(has.build) + Number(has.gear)
  if (Number(has.deal) + smalls < 2) return null
  if (!has.deal) return 'noBig'
  return smalls === 2 ? 'full' : 'pair'
}

/** The bento's Build PC tile: the cheapest prebuilt PC with a price; any prebuilt's photo stands in for a missing one. */
export function cheapestBuild(pcs: { price: number | null; image: string | null }[]): { fromPrice: number; image: string | null } | null {
  let cheapest: { price: number; image: string | null } | null = null
  for (const pc of pcs) if (pc.price !== null && (!cheapest || pc.price < cheapest.price)) cheapest = { price: pc.price, image: pc.image }
  if (!cheapest) return null
  return { fromPrice: cheapest.price, image: cheapest.image ?? pcs.find((pc) => pc.image)?.image ?? null }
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
