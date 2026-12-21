import config from '@payload-config'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { getPayload } from 'payload'

import { PrintSheet } from '@/components/staff/PrintSheet'
import { orderPrint } from '@/lib/inventory/printData'

export const metadata = { title: 'Phiếu xuất kho của đơn', robots: { index: false, follow: false } }

async function OrderContent({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  // Request-time only: without this, Payload's session check (new Date()) runs during a prerender and logs an error.
  await connection()
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  // Đăng nhập xong thì quay lại đúng tờ in (như staffCtx của các màn hình quản trị).
  if (!user) redirect(`/admin/login?redirect=${encodeURIComponent(`/nhanh/in/don/${code}`)}`)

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
