import config from '@payload-config'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { getPayload } from 'payload'

import { PrintSheet } from '@/components/staff/PrintSheet'
import { voucherPrint } from '@/lib/inventory/printData'

export const metadata = { title: 'In phiếu kho', robots: { index: false, follow: false } }

async function VoucherContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  // Request-time only: without this, Payload's session check (new Date()) runs during a prerender and logs an error.
  await connection()
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  // Đăng nhập xong thì quay lại đúng tờ in (như staffCtx của các màn hình quản trị).
  if (!user) redirect(`/admin/login?redirect=${encodeURIComponent(`/nhanh/in/phieu/${id}`)}`)

  const n = /^\d{1,9}$/.test(id) ? Number(id) : null
  const doc = n === null ? null : await voucherPrint(payload, n)
  if (!doc) notFound()
  return <PrintSheet doc={doc} />
}

// Runtime data (cookies via headers) must sit under Suspense with cacheComponents.
export default function VoucherPrintPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={null}>
      <VoucherContent params={props.params} />
    </Suspense>
  )
}
