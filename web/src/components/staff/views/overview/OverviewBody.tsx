import { Plus } from '@phosphor-icons/react/dist/ssr'
import Link from 'next/link'

import {
  BarChart,
  Button,
  DataTable,
  dmy,
  money,
  Notice,
  pct,
  qty,
  StatTile,
  type Column,
} from '@/components/staff/ui'
import { loadOverview, type Overview as OverviewData } from '@/lib/staff/overview'
import type { ResolvedRange } from '@/lib/staff/period'
import type { StaffCtx } from '@/lib/staff/view'

import styles from '../Overview.module.css'
import { ActivityFeed } from './ActivityFeed'
import { HBarList } from './HBarList'
import { Onboarding } from './Onboarding'
import { TodoStrip } from './TodoStrip'

type RestockRow = OverviewData['restock'][number]

const RESTOCK_COLUMNS: Column<RestockRow>[] = [
  {
    key: 'sku',
    header: 'SKU',
    width: '112px',
    cell: (r) => <span className={styles.mono}>{r.sku}</span>,
  },
  {
    key: 'name',
    header: 'Tên hàng',
    cell: (r) => (
      <span className={styles.name} title={r.name}>
        {r.name}
      </span>
    ),
  },
  {
    key: 'stockQty',
    header: 'Tồn',
    align: 'right',
    width: '56px',
    cell: (r) => (
      <span className={r.stockQty <= 0 ? styles.neg : undefined}>{qty(r.stockQty)}</span>
    ),
  },
  {
    key: 'daysLeft',
    header: 'Đủ bán',
    align: 'right',
    width: '76px',
    cell: (r) =>
      r.daysLeft == null ? (
        '—'
      ) : r.daysLeft === 0 ? (
        <span className={styles.neg}>Hết</span>
      ) : (
        `${qty(r.daysLeft)} ngày`
      ),
  },
]

/** Nhãn mốc của chuỗi biểu đồ: `21/12` theo ngày, `12/2026` theo tháng. */
const seriesLabel = (key: string) =>
  key.length === 7
    ? `${key.slice(5, 7)}/${key.slice(0, 4)}`
    : `${key.slice(8, 10)}/${key.slice(5, 7)}`

/**
 * Phần dữ liệu của Tổng quan: chạy loadOverview rồi dựng các khối. View đặt nó trong `<Suspense>` (khung xương trong
 * lúc tải), nên chỉ gọi sau `staffCtx` (ctx là bằng chứng đã đăng nhập).
 */
export async function OverviewBody({
  ctx,
  range,
  span,
}: {
  ctx: StaffCtx
  range: ResolvedRange
  /** Kỳ viết bằng ngày, vd. "01/12 đến 21/12/2026". */
  span: string
}) {
  const ov = await loadOverview(ctx.payload, range, ctx.now)
  const monthly = ov.series[0]?.day.length === 7
  const restockIds = ov.restock.map((r) => r.id).join(',')
  // Tổng quan chỉ có kỳ đặt tên (hôm nay, 7 ngày, tháng này, tháng trước): Báo cáo nhận đúng khóa đó, nút kỳ sáng đúng.
  const profitReport = `/admin/bao-cao?tab=lai-gop&range=${range.key}`

  return (
    <>
      <TodoStrip todo={ov.todo} now={ctx.now} />

      <section className={`${styles.panel} ${styles.kpis}`} aria-label="Chỉ số trong kỳ">
        <StatTile
          label="Doanh thu"
          value={money(ov.revenue.value)}
          delta={{ pct: ov.revenue.deltaPct, goodWhen: 'up' }}
          hint="Đơn đã chốt, gồm VAT"
        />
        <StatTile
          label="Lãi gộp"
          value={money(ov.grossProfit.value)}
          delta={{ pct: ov.grossProfit.deltaPct, goodWhen: 'up' }}
          hint={`Tỷ suất ${pct(ov.margin)} trên doanh thu chưa VAT`}
        />
        <StatTile
          label="Số đơn chốt"
          value={qty(ov.orders.value)}
          delta={{ pct: ov.orders.deltaPct, goodWhen: 'up' }}
          hint="Đã xác nhận, đang giao, đã xong"
        />
        <StatTile
          label="Giá trị tồn kho"
          value={money(ov.inventoryValue)}
          hint={`${qty(ov.skuCount)} mã, theo giá vốn bình quân. Số hiện tại, không theo kỳ`}
          href="/admin/kho/ton-kho"
        />
      </section>

      {ov.grossProfitCostMissing > 0 && (
        <div className={styles.block}>
          <Notice tone="warn" action={<Link href={profitReport}>Xem trong báo cáo lãi gộp</Link>}>
            {qty(ov.grossProfitCostMissing)} dòng bán trong kỳ chưa có giá vốn, nên lãi gộp có thể
            cao hơn thực tế.
          </Notice>
        </div>
      )}

      <div className={styles.grid2}>
        {ov.onboarding && !ov.onboarding.openingPosted ? (
          <Onboarding steps={ov.onboarding} />
        ) : (
          <section className={styles.panel} aria-labelledby="ov-chart-h">
            <div className={styles.panelHead}>
              <h2 id="ov-chart-h">Doanh thu và lãi gộp theo {monthly ? 'tháng' : 'ngày'}</h2>
            </div>
            <div className={styles.chartBody}>
              <BarChart
                data={ov.series.map((d) => ({
                  label: seriesLabel(d.day),
                  a: d.revenue,
                  b: d.profit,
                }))}
                aLabel="Doanh thu"
                bLabel="Lãi gộp"
                format={money}
                labelHeader={monthly ? 'Tháng' : 'Ngày'}
                summary={`Doanh thu và lãi gộp theo ${monthly ? 'tháng' : 'ngày'}, ${range.label.toLowerCase()} ${span}`}
              />
            </div>
          </section>
        )}

        <section className={`${styles.panel} ${styles.restock}`} aria-labelledby="ov-restock-h">
          <div className={styles.panelHead}>
            <h2 id="ov-restock-h">Cần nhập hàng</h2>
            <Link href="/admin/kho/ton-kho" className={styles.headLink}>
              Xem tồn kho
            </Link>
          </div>
          <DataTable
            columns={RESTOCK_COLUMNS}
            rows={ov.restock}
            rowKey={(r) => r.id}
            rowHref={(r) => `/admin/bao-cao?tab=the-kho&product=${r.id}`}
            caption="Mã cần nhập hàng, ít ngày đủ bán nhất trước"
            empty="Không có mã nào sắp hết."
            capHeight={false}
          />
          {ov.restock.length > 0 && (
            <div className={styles.panelFoot}>
              <Button
                href={`/admin/kho/phieu/moi?type=purchase&products=${restockIds}`}
                icon={<Plus />}
              >
                Tạo phiếu nhập từ các mã này
              </Button>
            </div>
          )}
        </section>
      </div>

      <div className={styles.grid3}>
        <HBarList
          id="ov-top-h"
          title="Bán chạy trong kỳ"
          note="theo doanh thu"
          items={ov.topSellers.map((t) => ({
            key: t.id,
            label: t.name,
            value: t.revenue,
            text: money(t.revenue),
          }))}
          empty="Chưa bán được mã nào trong kỳ này."
        />
        <HBarList
          id="ov-cat-h"
          title="Giá trị tồn theo danh mục"
          items={ov.stockByCategory.map((c) => ({
            key: c.category,
            label: c.category,
            value: c.value,
            text: money(c.value),
          }))}
          empty="Kho chưa có hàng."
        />
        <ActivityFeed items={ov.activity} now={ctx.now} />
      </div>

      <p className={styles.lockline}>
        {ov.lockedThrough ? `Sổ đã khóa đến hết ${dmy(ov.lockedThrough)}. ` : 'Sổ chưa khóa. '}
        <Link href="/admin/globals/site-settings">
          {ov.lockedThrough ? 'Đổi ngày khóa sổ' : 'Đặt ngày khóa sổ'}
        </Link>
      </p>
    </>
  )
}
