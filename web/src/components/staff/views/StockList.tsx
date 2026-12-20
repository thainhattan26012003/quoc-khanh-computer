import type { AdminViewServerProps } from 'payload'
import { Suspense } from 'react'

import { PageHeader, Skeleton } from '@/components/staff/ui'
import { StaffView, staffCtx } from '@/lib/staff/view'
import { StockBody } from './stock/StockBody'

/** Tồn kho (`/admin/kho/ton-kho`). Chặn đăng nhập trước, rồi dựng khung; dữ liệu đọc trong StockBody dưới <Suspense>. */
export async function StockList(props: AdminViewServerProps) {
  const ctx = await staffCtx(props)
  return (
    <StaffView props={props} title="Tồn kho">
      <Suspense
        fallback={
          <>
            <PageHeader title="Tồn kho" />
            <Skeleton rows={10} />
          </>
        }
      >
        <StockBody ctx={ctx} />
      </Suspense>
    </StaffView>
  )
}
