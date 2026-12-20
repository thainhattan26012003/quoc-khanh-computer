import { redirect } from 'next/navigation'
import { Suspense } from 'react'

export const metadata = { title: 'Tạo đơn nhanh', robots: { index: false, follow: false } }

type SearchParams = Promise<Record<string, string | string[] | undefined>>

/** Đường dẫn cũ: chuyển sang màn hình trong quản trị, giữ nguyên query. */
async function ToAdmin({ searchParams }: { searchParams: SearchParams }): Promise<never> {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(await searchParams)) {
    for (const one of Array.isArray(v) ? v : v === undefined ? [] : [v]) qs.append(k, one)
  }
  redirect(qs.size ? `/admin/tao-don?${qs}` : '/admin/tao-don')
}

// searchParams chỉ có lúc chạy: với cacheComponents phải đọc dưới Suspense.
export default function QuickOrderRedirect({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={null}>
      <ToAdmin searchParams={searchParams} />
    </Suspense>
  )
}
