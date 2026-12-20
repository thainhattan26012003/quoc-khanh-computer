import { DownloadSimple } from '@phosphor-icons/react/dist/ssr'
import Link from 'next/link'
import type { AdminViewServerProps } from 'payload'
import { formatAdminURL } from 'payload/shared'
import { Suspense } from 'react'

import {
  Button,
  EmptyState,
  Notice,
  PageHeader,
  PeriodPicker,
  Skeleton,
  Tabs,
} from '@/components/staff/ui'
import { PROFIT_GROUP_LABEL, PROFIT_GROUPS, profitGroupOf } from '@/lib/inventory/reports'
import { resolveRange } from '@/lib/staff/period'
import { StaffView, staffCtx } from '@/lib/staff/view'

import styles from './Reports.module.css'
import { ProductPicker } from './reports/ProductPicker'
import { ReportBody, type ReportTab } from './reports/ReportBody'

const TABS: { key: ReportTab; label: string; file: string }[] = [
  { key: 'nxt', label: 'Nhập – xuất – tồn', file: 'nhap-xuat-ton' },
  { key: 'the-kho', label: 'Thẻ kho', file: 'the-kho' },
  { key: 'lai-gop', label: 'Lãi gộp', file: 'lai-gop' },
  { key: 'mua-vao', label: 'Mua vào (bảng kê)', file: 'bang-ke-mua-vao' },
]

/** Ngày sớm nhất nhận từ URL: năm 0000 qua được kiểm tra ngày của JS nhưng Postgres (`::date`) báo lỗi. */
const MIN_DAY = '1900-01-01'

const qs = (o: Record<string, string | number | undefined>) =>
  new URLSearchParams(
    Object.entries(o)
      .filter((e): e is [string, string | number] => e[1] !== undefined && e[1] !== '')
      .map(([k, v]) => [k, String(v)]),
  ).toString()

/**
 * Báo cáo kho và lãi gộp (`/admin/bao-cao?tab=nxt|the-kho|lai-gop|mua-vao&range=&from=&to=&product=&group=`).
 * Bốn báo cáo cũ của /nhanh/bao-cao trong vỏ quản trị: chọn kỳ nhanh, ô tổng, Thẻ kho chọn mã bằng ô gõ tìm, biểu đồ
 * lãi gộp, đi xuống thẻ kho và sổ kho. Phần đầu (kỳ, tab, nút Tải Excel) chỉ đọc URL; số liệu tải dưới Suspense.
 */
export async function Reports(props: AdminViewServerProps) {
  const ctx = await staffCtx(props)
  const { sp, now, payload } = ctx
  const tab = TABS.find((t) => t.key === sp.tab) ?? TABS[0]

  // Liên kết cũ (/nhanh/bao-cao?from=&to=) không có `range`: hai ngày đó là kỳ tùy chọn.
  const rangeKey = sp.range ?? (sp.from || sp.to ? 'custom' : undefined)
  const asked = resolveRange(rangeKey, sp.from, sp.to, now)
  const range = asked.from < MIN_DAY ? resolveRange('invalid', undefined, undefined, now) : asked
  const custom = range.key === 'custom'

  const productId = sp.product && /^\d{1,9}$/.test(sp.product) ? Number(sp.product) : undefined
  const badProduct = tab.key === 'the-kho' && !!sp.product && productId === undefined
  const group = profitGroupOf(sp.group) ?? 'day'

  const base = formatAdminURL({ adminRoute: payload.config.routes.admin, path: '/bao-cao' })
  const period = {
    range: range.key,
    from: custom ? range.from : undefined,
    to: custom ? range.to : undefined,
  }
  const href = (o: Record<string, string | number | undefined>) =>
    `${base}?${qs({ ...o, ...period })}`
  const cardHref = (id: number) => href({ tab: 'the-kho', product: id })
  const ledgerHref = (code: string) =>
    `${formatAdminURL({ adminRoute: payload.config.routes.admin, path: '/kho/so-kho' })}?${qs({ code, range: 'custom', from: range.from, to: range.to })}`

  const extra =
    tab.key === 'the-kho' ? { product: productId } : tab.key === 'lai-gop' ? { group } : {}
  // Thẻ kho chỉ có file khi mã có thật (mã sai thì màn hình báo "Không tìm thấy sản phẩm này.").
  const productFound =
    tab.key === 'the-kho' && productId !== undefined
      ? (
          await payload.count({
            collection: 'products',
            where: { id: { equals: productId } },
            overrideAccess: true,
          })
        ).totalDocs > 0
      : false
  const download =
    tab.key === 'the-kho' && !productFound
      ? null
      : `/api/stock-movements/reports/${tab.file}?${qs({ from: range.from, to: range.to, ...extra })}`
  const keep = {
    tab: tab.key,
    ...(tab.key === 'the-kho'
      ? { product: productId === undefined ? undefined : String(productId) }
      : {}),
    ...(tab.key === 'lai-gop' ? { group } : {}),
  }

  return (
    <StaffView props={props} title="Báo cáo">
      <PageHeader
        title="Báo cáo"
        description="Kho và lãi gộp theo kỳ. Số trên màn hình giống file Excel tải về."
        actions={
          download && (
            // `download` để Link không chặn cú bấm (tải file), `prefetch={false}` để không dựng file khi chưa bấm.
            <Button
              variant="primary"
              href={download}
              download
              prefetch={false}
              icon={<DownloadSimple />}
            >
              Tải Excel
            </Button>
          )
        }
      />
      <Tabs
        label="Loại báo cáo"
        active={tab.key}
        items={TABS.map((t) => ({
          key: t.key,
          label: t.label,
          href: href({ tab: t.key, product: t.key === 'the-kho' ? productId : undefined }),
        }))}
      />
      <div className={styles.stack}>
        <PeriodPicker range={range} keep={keep} />
        {range.fellBack && (
          <Notice tone="warn">Kỳ xem không hợp lệ: đang hiển thị tháng này.</Notice>
        )}
        {tab.key === 'lai-gop' && (
          <div className={styles.groupRow}>
            <span className={styles.headNote}>Gộp theo</span>
            <nav aria-label="Gộp lãi gộp theo" className={styles.groups}>
              {PROFIT_GROUPS.map((g) => (
                <Link
                  key={g}
                  href={href({ tab: 'lai-gop', group: g })}
                  className={styles.group}
                  aria-current={g === group ? 'true' : undefined}
                >
                  {PROFIT_GROUP_LABEL[g]}
                </Link>
              ))}
            </nav>
          </div>
        )}
        {tab.key === 'the-kho' && (
          <>
            <ProductPicker hrefBase={href({ tab: 'the-kho' })} />
            {badProduct && (
              <Notice tone="warn">
                Mã sản phẩm trên đường dẫn không hợp lệ. Chọn lại sản phẩm trong ô phía trên.
              </Notice>
            )}
            {productId === undefined && (
              <EmptyState
                title="Chọn một sản phẩm để xem thẻ kho"
                body="Gõ SKU hoặc vài chữ trong tên, rồi chọn trong danh sách."
              />
            )}
          </>
        )}
        <Suspense
          key={`${tab.key}|${range.from}|${range.to}|${productId ?? ''}|${group}`}
          fallback={
            <div className={styles.panel}>
              <Skeleton rows={8} height={18} />
            </div>
          }
        >
          <ReportBody
            payload={payload}
            tab={tab.key}
            from={range.from}
            to={range.to}
            productId={productId}
            group={group}
            cardHref={cardHref}
            ledgerHref={ledgerHref}
          />
        </Suspense>
      </div>
    </StaffView>
  )
}
