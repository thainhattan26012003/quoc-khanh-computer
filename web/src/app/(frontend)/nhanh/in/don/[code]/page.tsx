import config from '@payload-config'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { Suspense } from 'react'
import { getPayload } from 'payload'

import { PrintSheet } from '@/components/staff/PrintSheet'
import { orderPrint } from '@/lib/inventory/printData'

// Ids/codes are unknown at build time; the store layout's pathname hooks need a runtime render, so opt out of the instant shell (same as dat-hang/[code]).
export const instant = false

export const metadata = { title: 'Phiếu xuất kho của đơn', robots: { index: false, follow: false } }

async function OrderContent({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user) redirect('/admin/login')

  const doc = await orderPrint(payload, decodeURIComponent(code))
  if (!doc) notFound()
  return <PrintSheet doc={doc} />
}

// Runtime data (cookies via headers) must sit under Suspense with cacheComponents.
export default function OrderPrintPage(props: { params: Promise<{ code: string }> }) {
  return (
    <Suspense fallback={null}>
      <OrderContent params={props.params} />
    </Suspense>
  )
}
