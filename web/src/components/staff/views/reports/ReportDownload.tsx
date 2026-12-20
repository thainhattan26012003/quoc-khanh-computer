import { DownloadSimple } from '@phosphor-icons/react/dist/ssr'
import type { Payload } from 'payload'

import { Button } from '@/components/staff/ui'

/**
 * Nút "Tải Excel" của trang Báo cáo. Thẻ kho chỉ có file khi mã có thật (mã sai thì màn hình báo "Không tìm thấy sản
 * phẩm này."), nên nút đọc CSDL: nó nằm dưới Suspense riêng để phần đầu trang hiện ngay, như mọi số liệu khác.
 */
export async function ReportDownload({
  payload,
  href,
  productId,
}: {
  payload: Payload
  href: string
  /** Chỉ có ở tab Thẻ kho: undefined là chưa chọn mã. */
  productId?: number | 'none'
}) {
  if (productId !== undefined) {
    if (productId === 'none') return null
    const found = await payload.count({ collection: 'products', where: { id: { equals: productId } }, overrideAccess: true })
    if (found.totalDocs === 0) return null
  }
  // `download` để Link không chặn cú bấm (tải file), `prefetch={false}` để không dựng file khi chưa bấm.
  return (
    <Button variant="primary" href={href} download prefetch={false} icon={<DownloadSimple />}>
      Tải Excel
    </Button>
  )
}
