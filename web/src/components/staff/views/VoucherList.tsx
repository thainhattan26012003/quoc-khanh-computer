import type { AdminViewServerProps } from 'payload'

import { EmptyState, PageHeader } from '@/components/staff/ui'
import { StaffView, staffCtx } from '@/lib/staff/view'

/** Phiếu kho, danh sách (`/admin/kho/phieu`). Thân tạm (T3): task sau viết màn hình thật, giữ tên export. */
export async function VoucherList(props: AdminViewServerProps) {
  await staffCtx(props)
  return (
    <StaffView props={props} title="Phiếu kho">
      <PageHeader title="Phiếu kho" />
      <EmptyState title="Đang xây dựng" body="Màn hình này sẽ có trong bản cập nhật tới." />
    </StaffView>
  )
}
