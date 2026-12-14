export const RECENT_KEY = 'qk-recent-searches-v1'
export const RECENT_MAX = 5

/** Most recent first, case-insensitive de-duplication, capped at RECENT_MAX. */
export function addRecent(list: string[], query: string): string[] {
  const q = query.trim().replace(/\s+/g, ' ')
  if (!q) return list
  const rest = list.filter((x) => x.toLowerCase() !== q.toLowerCase())
  return [q, ...rest].slice(0, RECENT_MAX)
}

export function parseRecent(raw: string | null): string[] {
  if (!raw) return []
  try {
    const v: unknown = JSON.parse(raw)
    if (!Array.isArray(v)) return []
    return v.filter((x): x is string => typeof x === 'string' && x.trim() !== '').slice(0, RECENT_MAX)
  } catch {
    return []
  }
}
