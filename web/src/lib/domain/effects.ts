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

/**
 * In-stock products with a real discount. Deals with a photo come first (deal #1 fills the hero tile and the big card,
 * which would otherwise show an empty frame); within each group the biggest saving first, then best sellers.
 */
export function pickDeals(list: ListingProduct[], n = 5): ListingProduct[] {
  const bare = (p: ListingProduct) => Number(p.image === null)
  return list
    .filter(isDeal)
    .sort((a, b) => bare(a) - bare(b) || savingOf(b) - savingOf(a) || b.soldCount - a.soldCount)
    .slice(0, n)
}

/**
 * Layout of the home deals grid (DealGrid shows at most 5); every cell is filled at every width. No deals: null, the
 * section is left out.
 * - Wide screens: five deals take 4 columns, the big card 2×2 beside a 2×2 block. One to four: a single row of n + 1
 *   columns, the big card two columns wide (laid out sideways).
 * - Narrow screens (two columns): the big card spans the row when the other deals pair up (`narrowFull`, odd n);
 *   with 2 or 4 deals it takes one cell, so the rest still fill whole rows.
 */
export function dealGridLayout(n: number): { cols: number; row: boolean; narrowFull: boolean } | null {
  if (n <= 0) return null
  const narrowFull = n % 2 === 1
  return n >= 5 ? { cols: 4, row: false, narrowFull } : { cols: n + 1, row: true, narrowFull }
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

/**
 * The sale end date the deals share, for the note under "Giá tốt tuần này": only when every deal ends on the same
 * Vietnam calendar day (the same label). Otherwise null: one deal's date would read as the end of all of them.
 */
export function sharedSaleEnd(deals: { saleEndsAt: string | null }[]): string | null {
  const first = deals[0]?.saleEndsAt
  if (!first) return null
  const day = (iso: string | null) => {
    const d = iso ? new Date(iso) : null
    return d && !Number.isNaN(d.getTime()) ? vnDate(d).key : null
  }
  const key = day(first)
  return key !== null && deals.every((d) => day(d.saleEndsAt) === key) ? first : null
}

/** "Giá giảm đến hết dd/mm" while the end date (Vietnam calendar day) is today or later, otherwise null. */
export function saleEndsLabel(iso: string | null, now: Date): string | null {
  if (!iso) return null
  const end = new Date(iso)
  if (Number.isNaN(end.getTime())) return null
  const e = vnDate(end)
  return e.key >= vnDate(now).key ? `Giá giảm đến hết ${e.dd}/${e.mm}` : null
}
