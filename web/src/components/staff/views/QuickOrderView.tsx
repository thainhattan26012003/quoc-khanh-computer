import type { AdminViewServerProps } from 'payload'
import { Suspense } from 'react'

import { PageHeader, Skeleton } from '@/components/staff/ui'
import { StaffView, staffCtx } from '@/lib/staff/view'

import { QuickOrderBody } from './quickOrder/QuickOrderBody'

/** Tạo đơn nhanh (`/admin/tao-don`): một cột, dùng tốt trên điện thoại ở quầy. `/nhanh/tao-don` chuyển về đây. */
export async function QuickOrderView(props: AdminViewServerProps) {
  const ctx = await staffCtx(props)
  return (
    <StaffView props={props} title="Tạo đơn nhanh">
      <PageHeader title="Tạo đơn nhanh" description="Chốt đơn bán tại quầy hoặc qua Zalo. Lưu xong kho trừ ngay." />
      <Suspense fallback={<Skeleton rows={6} height={48} />}>
        <QuickOrderBody ctx={ctx} />
      </Suspense>
    </StaffView>
  )
}
