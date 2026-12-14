/** Numeric product ids only, deduped, sorted, capped: a stable cache key and a bounded query. */
export function normalizeIds(ids: string[], cap = 100): string[] {
  return [...new Set(ids.map((i) => i.trim()).filter((i) => /^\d+$/.test(i)))]
    .sort((a, b) => Number(a) - Number(b))
    .slice(0, cap)
}
