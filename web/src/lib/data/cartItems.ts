import { normalizeIds } from '@/lib/domain/ids'
import type { CartItemData } from '@/lib/checkout'

import { findPublishedByIds } from './productsRead'

export function toCartItems(products: Awaited<ReturnType<typeof findPublishedByIds>>): CartItemData[] {
  return products.map((p) => ({ id: p.id, name: p.name, slug: p.slug, image: p.image, price: p.price, stockStatus: p.stockStatus }))
}

/** Live read, no Next cache layer: what /cart-items.json?fresh=1 serves and what the pre-submit price check trusts. */
export async function getCartItemsFresh(ids: string[]): Promise<CartItemData[]> {
  return toCartItems(await findPublishedByIds(normalizeIds(ids)))
}
