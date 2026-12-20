import type { AdminViewServerProps } from 'payload'
import { Suspense } from 'react'

import { Skeleton } from '@/components/staff/ui'
import { StaffView, staffCtx } from '@/lib/staff/view'

import { VoucherDocBody } from './voucher/VoucherDocBody'

/** Phiếu kho, tạo/sửa/xem (`/admin/kho/phieu/moi?type=…`, `/admin/kho/phieu/:id`): trình soạn phiếu nháp, phiếu đã ghi sổ chỉ đọc. */
export async function VoucherDocView(props: AdminViewServerProps) {
  const ctx = await staffCtx(props)
  return (
    <StaffView props={props} title="Phiếu kho">
      <Suspense fallback={<Skeleton rows={8} />}>
        <VoucherDocBody ctx={ctx} req={props.initPageResult.req} />
      </Suspense>
    </StaffView>
  )
}
