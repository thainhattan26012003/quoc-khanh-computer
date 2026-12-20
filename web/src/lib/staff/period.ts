/** Kỳ xem của màn hình quản trị. Ngày là ngày Việt Nam `YYYY-MM-DD`. Hàm `resolveRange` có ở T3. */
export type RangeKey = 'today' | '7d' | 'month' | 'last-month' | 'quarter' | 'year' | 'custom'

export type ResolvedRange = { key: RangeKey; from: string; to: string; prevFrom: string; prevTo: string; label: string }
