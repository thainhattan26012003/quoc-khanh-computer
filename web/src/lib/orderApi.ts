import { mapCheckoutResponse, mapLookupResponse, LOOKUP_ERROR_MESSAGE, type CartItemData, type CheckoutOutcome, type LookupOutcome } from '@/lib/checkout'

async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json()
  } catch {
    return null
  }
}

export async function fetchLookup(phone: string, code: string): Promise<LookupOutcome> {
  try {
    const res = await fetch(`/api/orders/lookup?phone=${encodeURIComponent(phone)}&code=${encodeURIComponent(code)}`, { cache: 'no-store' })
    return mapLookupResponse(res.status, await readJson(res))
  } catch {
    return { kind: 'error', message: LOOKUP_ERROR_MESSAGE }
  }
}

export type CheckoutBody = {
  idempotencyKey: string
  customerName: string
  phone: string
  address?: string
  note?: string
  payment: 'cod' | 'bank_transfer'
  lines: { productId: string; qty: number }[]
  website?: string
}

const CHECKOUT_TIMEOUT_MS = 20_000

/** Network errors and timeouts come back as status 0 so the caller retries with the same key. */
export async function postCheckout(body: CheckoutBody): Promise<CheckoutOutcome> {
  try {
    const res = await fetch('/api/orders/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(CHECKOUT_TIMEOUT_MS),
    })
    return mapCheckoutResponse(res.status, await readJson(res))
  } catch {
    return mapCheckoutResponse(0, null)
  }
}

/** Fresh display data for the given ids, or null when it could not be read. */
export async function fetchCartItems(ids: string[]): Promise<CartItemData[] | null> {
  try {
    const res = await fetch(`/cart-items.json?fresh=1&ids=${encodeURIComponent(ids.join(','))}`, { cache: 'no-store' })
    if (!res.ok) return null
    const body = (await readJson(res)) as { items?: CartItemData[] } | null
    return Array.isArray(body?.items) ? body.items : null
  } catch {
    return null
  }
}
