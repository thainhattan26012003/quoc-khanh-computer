import type { AdminViewServerProps } from 'payload'
import { Suspense } from 'react'

import { PageHeader, Skeleton } from '@/components/staff/ui'
import { NewVoucherMenu } from '@/components/staff/views/voucher/NewVoucherMenu'
import { VoucherListBody } from '@/components/staff/views/voucher/VoucherListBody'
import { staffCtx, StaffView } from '@/lib/staff/view'

/** Phiếu kho, danh sách (`/admin/kho/phieu`): tab trạng thái, lọc trên URL, 25 phiếu một trang, mới nhất trước. */
export async function VoucherList(props: AdminViewServerProps) {
  const ctx = await staffCtx(props)
  return (
    <StaffView props={props} title="Phiếu kho">
      <PageHeader title="Phiếu kho" actions={<NewVoucherMenu />} />
      <Suspense fallback={<Skeleton rows={8} />}>
        <VoucherListBody ctx={ctx} />
      </Suspense>
    </StaffView>
  )
}
