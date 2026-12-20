import type { AdminViewServerProps } from 'payload'

import { EmptyState, PageHeader } from '@/components/staff/ui'
import { StaffView, staffCtx } from '@/lib/staff/view'

/** Tồn kho (`/admin/kho/ton-kho`). Thân tạm (T3): task sau viết màn hình thật, giữ tên export. */
export async function StockList(props: AdminViewServerProps) {
  await staffCtx(props)
  return (
    <StaffView props={props} title="Tồn kho">
      <PageHeader title="Tồn kho" />
      <EmptyState title="Đang xây dựng" body="Màn hình này sẽ có trong bản cập nhật tới." />
    </StaffView>
  )
}
