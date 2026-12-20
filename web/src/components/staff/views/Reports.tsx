import type { AdminViewServerProps } from 'payload'

import { EmptyState, PageHeader } from '@/components/staff/ui'
import { StaffView, staffCtx } from '@/lib/staff/view'

/** Báo cáo kho và lãi gộp (`/admin/bao-cao`). Thân tạm (T3): task sau viết màn hình thật, giữ tên export. */
export async function Reports(props: AdminViewServerProps) {
  await staffCtx(props)
  return (
    <StaffView props={props} title="Báo cáo">
      <PageHeader title="Báo cáo" />
      <EmptyState title="Đang xây dựng" body="Màn hình này sẽ có trong bản cập nhật tới." />
    </StaffView>
  )
}
