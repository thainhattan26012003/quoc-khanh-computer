import type { AdminViewServerProps } from 'payload'
import { Suspense } from 'react'

import { PageHeader, Skeleton } from '@/components/staff/ui'
import { StaffView, staffCtx } from '@/lib/staff/view'
import { InboxBody } from './inbox/InboxBody'

/** Hộp thư (`/admin/hop-thu`). Chặn đăng nhập trước, rồi dựng khung; dữ liệu đọc trong InboxBody dưới <Suspense>. */
export async function Inbox(props: AdminViewServerProps) {
  const ctx = await staffCtx(props)
  return (
    <StaffView props={props} title="Hộp thư">
      <Suspense
        fallback={
          <>
            <PageHeader title="Hộp thư" />
            <Skeleton rows={10} />
          </>
        }
      >
        <InboxBody ctx={ctx} />
      </Suspense>
    </StaffView>
  )
}
