import { getCartItemsFresh, toCartItems } from '@/lib/data/cartItems'
import { getProductsByIds } from '@/lib/data/products'
import { normalizeIds } from '@/lib/domain/ids'

// Not under /api: that prefix belongs to Payload. Display data for the cart: name, image, current price, stock.
// Default: cached read for display (tag 'products', expired immediately on every product edit).
// ?fresh=1: uncached database read; the checkout uses it right before posting so it can never act on a stale price.
export async function GET(req: Request) {
  const url = new URL(req.url)
  const ids = normalizeIds((url.searchParams.get('ids') ?? '').split(','))
  const items = url.searchParams.get('fresh') === '1' ? await getCartItemsFresh(ids) : toCartItems(await getProductsByIds(ids))
  return Response.json({ items }, { headers: { 'Cache-Control': 'no-store' } })
}
