import config from '@payload-config'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { Suspense } from 'react'
import { getPayload } from 'payload'

import { PrintSheet } from '@/components/staff/PrintSheet'
import { voucherPrint } from '@/lib/inventory/printData'

// Ids/codes are unknown at build time; the store layout's pathname hooks need a runtime render, so opt out of the instant shell (same as dat-hang/[code]).
export const instant = false

export const metadata = { title: 'In phiếu kho', robots: { index: false, follow: false } }

async function VoucherContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user) redirect('/admin/login')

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
