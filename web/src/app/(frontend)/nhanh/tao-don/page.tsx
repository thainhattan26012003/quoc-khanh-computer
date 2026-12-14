import config from '@payload-config'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { getPayload } from 'payload'

import { getSearchItems } from '@/lib/data/products'

import { QuickOrder, type StockInfo } from './QuickOrder'

export const metadata = { title: 'Tạo đơn nhanh', robots: { index: false, follow: false } }

async function QuickOrderContent() {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user) redirect('/admin/login')

  const items = await getSearchItems()
  // Live stock (the search index is cached); staff session, so normal access rules apply.
  const products = await payload.find({
    collection: 'products',
    pagination: false,
    depth: 0,
    user,
    overrideAccess: false,
    select: { stockQty: true, allowPreorder: true },
  })
  const stock: Record<string, StockInfo> = {}
  for (const p of products.docs) stock[String(p.id)] = { stockQty: p.stockQty ?? 0, allowPreorder: Boolean(p.allowPreorder) }

  return <QuickOrder items={items} stock={stock} />
}

// Runtime data (cookies via headers) must sit under Suspense with cacheComponents.
export default function QuickOrderPage() {
  return (
    <Suspense fallback={null}>
      <QuickOrderContent />
    </Suspense>
  )
}
