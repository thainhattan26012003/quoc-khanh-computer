export type OrderStatus = 'new' | 'confirmed' | 'shipping' | 'completed' | 'cancelled'
export type StockStatus = 'in_stock' | 'preorder' | 'out_of_stock'
export type PaymentMethod = 'cod' | 'bank_transfer'
export type OrderSource = 'web' | 'zalo' | 'store'
export type StockEffect = 'deduct' | 'restore' | 'none'

export type OrderSummary = {
  code: string
  lines: { name: string; qty: number; unitPrice: number }[]
  total: number
  payment: PaymentMethod
  customerName: string
  phone: string
}

export type FilterDefinition = { key: string; label: string; kind: 'enum' | 'range'; unit?: string }

export type ListingProduct = {
  id: string
  slug: string
  name: string
  brand: string
  image: string | null
  /** Up to 3 gallery URLs; the first equals `image`. */
  images: string[]
  warrantyMonths: number | null
  /** Up to 2 extra spec chips for the card hover. */
  peek: string[]
  shortSpecs: string
  price: number | null
  compareAtPrice: number | null
  saleEndsAt: string | null
  badges: ('hot' | 'new')[]
  stockStatus: StockStatus
  attrs: Record<string, string | number>
  soldCount: number
  createdAt: string
}

/** What a product card may send to the browser. soldCount stays on the server (it would show competitors the sales). */
export type CardProduct = Omit<ListingProduct, 'soldCount'> & { soldCount?: never }

export function toCard({ soldCount: _sold, ...card }: ListingProduct): CardProduct {
  return card
}

export type ListingFilters = {
  brands: string[]
  priceMin?: number
  priceMax?: number
  inStockOnly: boolean
  attrs: Record<string, string[] | { min?: number; max?: number }>
  sort: 'best' | 'price_asc' | 'price_desc' | 'new'
  page: number
}

export type SearchItem = {
  id: string
  slug: string
  name: string
  brand: string
  categoryName: string
  price: number | null
  image: string | null
}
