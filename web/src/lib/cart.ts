export type CartLine = { productId: string; qty: number }

export const CART_KEY = 'qk-cart-v1'
export const MIN_QTY = 1
export const MAX_QTY = 99

export function clampQty(qty: number): number {
  if (!Number.isFinite(qty)) return MIN_QTY
  return Math.min(MAX_QTY, Math.max(MIN_QTY, Math.trunc(qty)))
}

/** Reads the stored cart. Anything malformed becomes an empty cart (never throws). */
export function parseCart(raw: string | null): CartLine[] {
  if (!raw) return []
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(data)) return []
  const merged = new Map<string, number>()
  for (const item of data) {
    if (!item || typeof item !== 'object') continue
    const { productId, qty } = item as Record<string, unknown>
    const id = typeof productId === 'number' ? String(productId) : productId
    if (typeof id !== 'string' || id === '' || typeof qty !== 'number' || !Number.isFinite(qty)) continue
    merged.set(id, clampQty((merged.get(id) ?? 0) + qty))
  }
  return [...merged].map(([productId, qty]) => ({ productId, qty }))
}

export function serializeCart(lines: CartLine[]): string {
  return JSON.stringify(lines.map(({ productId, qty }) => ({ productId, qty })))
}

export type CartAction =
  | { type: 'set'; lines: CartLine[] }
  | { type: 'add'; id: string; qty: number }
  | { type: 'setQty'; id: string; qty: number }
  | { type: 'remove'; id: string }
  | { type: 'clear' }

export function cartReducer(lines: CartLine[], action: CartAction): CartLine[] {
  switch (action.type) {
    case 'set':
      return action.lines
    case 'add': {
      const found = lines.find((l) => l.productId === action.id)
      if (found) return lines.map((l) => (l === found ? { ...l, qty: clampQty(l.qty + action.qty) } : l))
      return [...lines, { productId: action.id, qty: clampQty(action.qty) }]
    }
    case 'setQty':
      return lines.map((l) => (l.productId === action.id ? { ...l, qty: clampQty(action.qty) } : l))
    case 'remove':
      return lines.filter((l) => l.productId !== action.id)
    case 'clear':
      return []
  }
}

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((n, l) => n + l.qty, 0)
}
