import type { AdminViewServerProps } from 'payload'

import { EmptyState, PageHeader } from '@/components/staff/ui'
import { StaffView, staffCtx } from '@/lib/staff/view'

/** Phiếu kho, tạo/sửa/xem (`/admin/kho/phieu/moi?type=…`, `/admin/kho/phieu/:id`). Thân tạm (T3): task sau viết màn hình thật, giữ tên export. */
export async function VoucherDocView(props: AdminViewServerProps) {
  await staffCtx(props)
  return (
    <StaffView props={props} title="Phiếu kho">
      <PageHeader title="Phiếu kho" />
      <EmptyState title="Đang xây dựng" body="Màn hình này sẽ có trong bản cập nhật tới." />
    </StaffView>
  )
}
