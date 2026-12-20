import type { AdminViewServerProps } from 'payload'

import { EmptyState, PageHeader } from '@/components/staff/ui'
import { StaffView, staffCtx } from '@/lib/staff/view'

/** Tạo đơn nhanh (`/admin/tao-don`). Thân tạm (T3): task sau viết màn hình thật, giữ tên export. */
export async function QuickOrderView(props: AdminViewServerProps) {
  await staffCtx(props)
  return (
    <StaffView props={props} title="Tạo đơn nhanh">
      <PageHeader title="Tạo đơn nhanh" />
      <EmptyState title="Đang xây dựng" body="Màn hình này sẽ có trong bản cập nhật tới." />
    </StaffView>
  )
}
