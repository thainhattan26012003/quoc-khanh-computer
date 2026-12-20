import type { AdminViewServerProps } from 'payload'
import { formatAdminURL } from 'payload/shared'
import { Suspense } from 'react'

import { dmy, Notice, PageHeader, Skeleton } from '@/components/staff/ui'
import { resolveRange, type RangeKey } from '@/lib/staff/period'
import { staffCtx } from '@/lib/staff/view'

import styles from './Overview.module.css'
import { OverviewBody } from './overview/OverviewBody'

/** Kỳ của Tổng quan (`?range=`), theo thứ tự nút. */
const RANGES: { key: RangeKey; label: string }[] = [
  { key: 'today', label: 'Hôm nay' },
  { key: '7d', label: '7 ngày' },
  { key: 'month', label: 'Tháng này' },
  { key: 'last-month', label: 'Tháng trước' },
]

/**
 * Tổng quan (`/admin`, thay view `dashboard`; Payload bọc sẵn DefaultTemplate nên không dùng StaffView).
 * Kế hoạch mục 4.7a: việc hôm nay, 4 chỉ số theo kỳ, biểu đồ (hoặc "Bắt đầu dùng kho"), cần nhập hàng, bán chạy,
 * tồn theo danh mục, vừa xảy ra, ngày khóa sổ. Kỳ trên URL `?range=today|7d|month|last-month`, mặc định tháng này.
 * Đầu trang và chọn kỳ hiện ngay; phần số liệu (OverviewBody) nằm trong Suspense với khung xương.
 */
export async function Overview(props: AdminViewServerProps) {
  const ctx = await staffCtx(props)
  const raw = ctx.sp.range
  // Tổng quan chỉ nhận 4 kỳ; giá trị khác (kể cả quý, năm, tùy chọn) đưa resolveRange một khóa lạ để rơi về tháng này
  // và bật fellBack.
  const known = RANGES.some((r) => r.key === raw)
  const range = resolveRange(!raw || known ? raw : 'invalid', undefined, undefined, ctx.now)

  const adminHome = formatAdminURL({ adminRoute: ctx.payload.config.routes.admin, path: '' }) || '/'
  // "01/12 đến 21/12/2026"; năm của ngày đầu chỉ ghi khi khác năm ngày cuối.
  const sameYear = range.from.slice(0, 4) === range.to.slice(0, 4)
  const span =
    range.from === range.to
      ? dmy(range.from)
      : `${sameYear ? dmy(range.from).slice(0, 5) : dmy(range.from)} đến ${dmy(range.to)}`

  return (
    <div
      className="gutter--left gutter--right"
      style={{ paddingBottom: 'var(--spacing-view-bottom)' }}
    >
      <PageHeader
        title="Tổng quan"
        description={`${range.label}, ${span}`}
        actions={
          <form method="get" action={adminHome} className={styles.periodForm}>
            <div className={styles.period} role="group" aria-label="Kỳ xem">
              {RANGES.map((r) => (
                <button
                  key={r.key}
                  type="submit"
                  name="range"
                  value={r.key}
                  aria-pressed={range.key === r.key}
                  className={styles.periodBtn}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </form>
        }
      />

      {range.fellBack && (
        <div className={styles.block}>
          <Notice tone="warn">Kỳ xem không hợp lệ, đang hiện tháng này.</Notice>
        </div>
      )}

      <Suspense key={range.key} fallback={<Skeleton rows={8} />}>
        <OverviewBody ctx={ctx} range={range} span={span} />
      </Suspense>
    </div>
  )
}
