import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'

import { OrderSuccess } from '@/components/store/OrderSuccess'
import { safeDecode } from '@/lib/domain/text'

// Order codes are unknown at build time; the layout's pathname hooks need a runtime render, so opt out of the instant shell.
export const instant = false

export const metadata: Metadata = { title: 'Đơn hàng | Quốc Khánh Computer', robots: { index: false, follow: false } }

async function Order({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const decoded = safeDecode(code)
  if (decoded === null) notFound()
  return <OrderSuccess code={decoded} />
}

export default function Page({ params }: { params: Promise<{ code: string }> }) {
  return (
    <Suspense fallback={<p aria-busy="true">Đang tải đơn hàng…</p>}>
      <Order params={params} />
    </Suspense>
  )
}
