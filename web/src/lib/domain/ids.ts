/**
 * A product id as it may arrive from a URL or localStorage: 1–9 digits. Postgres `integer` tops out at 2147483647
 * (10 digits), so anything longer would make the query throw (a 500) instead of simply matching nothing.
 */
export const PRODUCT_ID = /^\d{1,9}$/

/** Numeric product ids only, deduped, sorted, capped: a stable cache key and a bounded query. */
export function normalizeIds(ids: string[], cap = 100): string[] {
  return [...new Set(ids.map((i) => i.trim()).filter((i) => PRODUCT_ID.test(i)))]
    .sort((a, b) => Number(a) - Number(b))
    .slice(0, cap)
}
