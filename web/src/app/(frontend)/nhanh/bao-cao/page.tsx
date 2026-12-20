import { redirect } from 'next/navigation'
import { Suspense } from 'react'

export const metadata = { title: 'Báo cáo kho', robots: { index: false, follow: false } }

type SearchParams = Record<string, string | string[] | undefined>

/** Giữ nguyên mọi tham số (tab, from, to, product, group…), kể cả tham số lặp. */
async function Move({ searchParams }: { searchParams: Promise<SearchParams> }): Promise<never> {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(await searchParams))
    for (const one of Array.isArray(v) ? v : v === undefined ? [] : [v]) q.append(k, one)
  redirect(q.size ? `/admin/bao-cao?${q}` : '/admin/bao-cao')
}

// Báo cáo đã chuyển vào quản trị (/admin/bao-cao). searchParams là dữ liệu theo request: phải nằm dưới Suspense (cacheComponents).
export default function OldReportPage(props: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={null}>
      <Move searchParams={props.searchParams} />
    </Suspense>
  )
}
