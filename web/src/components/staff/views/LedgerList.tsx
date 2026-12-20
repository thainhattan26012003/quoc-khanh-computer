import type { AdminViewServerProps } from 'payload'

import { EmptyState, PageHeader } from '@/components/staff/ui'
import { StaffView, staffCtx } from '@/lib/staff/view'

/** Sổ kho (`/admin/kho/so-kho`). Thân tạm (T3): task sau viết màn hình thật, giữ tên export. */
export async function LedgerList(props: AdminViewServerProps) {
  await staffCtx(props)
  return (
    <StaffView props={props} title="Sổ kho">
      <PageHeader title="Sổ kho" />
      <EmptyState title="Đang xây dựng" body="Màn hình này sẽ có trong bản cập nhật tới." />
    </StaffView>
  )
}
