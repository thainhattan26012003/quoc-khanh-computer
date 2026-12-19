/** Pure helpers for the id lists kept in localStorage (compare tray, recently viewed). */

export function toggleCapped(list: string[], id: string, cap: number): { list: string[]; refused: boolean } {
  if (list.includes(id)) return { list: list.filter((x) => x !== id), refused: false }
  if (list.length >= cap) return { list, refused: true }
  return { list: [...list, id], refused: false }
}

/** How many recently viewed products are kept (qk-recent). */
export const RECENT_CAP = 8

export function pushRecent(list: string[], id: string, cap = RECENT_CAP): string[] {
  return [id, ...list.filter((x) => x !== id)].slice(0, cap)
}

export function readIds(raw: string | null): string[] {
  if (!raw) return []
  try {
    const v: unknown = JSON.parse(raw)
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}
