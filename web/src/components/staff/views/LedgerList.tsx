import type { AdminViewServerProps } from 'payload'
import { Suspense } from 'react'

import { PageHeader, Skeleton } from '@/components/staff/ui'
import { StaffView, staffCtx } from '@/lib/staff/view'
import { LedgerBody } from './ledger/LedgerBody'

/**
 * Sổ kho (`/admin/kho/so-kho`): mọi dòng sổ kho theo kỳ, mới nhất trước, chỉ đọc. Lọc theo sản phẩm (ô gõ tìm),
 * lý do, chứng từ; dòng đã hủy ẩn mặc định. Dữ liệu đọc trong `LedgerBody`, có khung xương khi đang tải.
 */
export async function LedgerList(props: AdminViewServerProps) {
  const ctx = await staffCtx(props)
  return (
    <StaffView props={props} title="Sổ kho">
      <Suspense
        fallback={
          <>
            <PageHeader title="Sổ kho" />
            <Skeleton rows={10} height={20} />
          </>
        }
      >
        <LedgerBody ctx={ctx} />
      </Suspense>
    </StaffView>
  )
}
