import type { AdminViewServerProps } from 'payload'

import { EmptyState, PageHeader } from '@/components/staff/ui'
import { StaffView, staffCtx } from '@/lib/staff/view'

/** Nhập / xuất Excel (`/admin/excel`). Thân tạm (T3): task sau viết màn hình thật, giữ tên export. */
export async function Excel(props: AdminViewServerProps) {
  await staffCtx(props)
  return (
    <StaffView props={props} title="Nhập / xuất Excel">
      <PageHeader title="Nhập / xuất Excel" />
      <EmptyState title="Đang xây dựng" body="Màn hình này sẽ có trong bản cập nhật tới." />
    </StaffView>
  )
}
