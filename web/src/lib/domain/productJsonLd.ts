import type { StockStatus } from './types'

const AVAILABILITY: Record<StockStatus, string> = {
  in_stock: 'https://schema.org/InStock',
  preorder: 'https://schema.org/PreOrder',
  out_of_stock: 'https://schema.org/OutOfStock',
}

export type ProductJsonLdInput = {
  name: string
  sku: string
  brand: string | null
  images: string[]
  description: string | null
  price: number | null
  stockStatus: StockStatus
  url: string
}

/** schema.org Product. `offers.price` is left out when the price is "contact us". */
export function buildProductJsonLd(p: ProductJsonLdInput): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    sku: p.sku,
    ...(p.brand ? { brand: { '@type': 'Brand', name: p.brand } } : {}),
    ...(p.images.length ? { image: p.images } : {}),
    ...(p.description ? { description: p.description } : {}),
    offers: {
      '@type': 'Offer',
      url: p.url,
      priceCurrency: 'VND',
      ...(p.price === null ? {} : { price: p.price }),
      availability: AVAILABILITY[p.stockStatus],
    },
  }
}

/** JSON for an inline <script>: `<` is escaped so a product name can never close the tag. */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}
