import { getSearchItems } from '@/lib/data/products'

// Not under /api: that prefix belongs to Payload. Cached by the 'products' tag inside getSearchItems.
export async function GET() {
  const items = await getSearchItems()
  return Response.json(items, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400' } })
}
