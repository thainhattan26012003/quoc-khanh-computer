import type { AdminViewServerProps } from 'payload'

import { EmptyState, PageHeader } from '@/components/staff/ui'
import { staffCtx } from '@/lib/staff/view'

/**
 * Tổng quan (`/admin`, thay view `dashboard`). Payload bọc sẵn DefaultTemplate cho view này nên không dùng StaffView.
 * Thân tạm (T3): task sau viết màn hình thật, giữ tên export.
 */
export async function Overview(props: AdminViewServerProps) {
  await staffCtx(props)
  return (
    <div
      className="gutter--left gutter--right"
      style={{ paddingBottom: 'var(--spacing-view-bottom)' }}
    >
      <PageHeader title="Tổng quan" />
      <EmptyState title="Đang xây dựng" body="Màn hình này sẽ có trong bản cập nhật tới." />
    </div>
  )
}
