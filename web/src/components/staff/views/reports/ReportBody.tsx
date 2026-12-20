import type { Payload } from 'payload'

import { EmptyState, money, Notice, pct, qty } from '@/components/staff/ui'
import { loadLedger, loadLosses, loadSaleLines, purchaseInvoices } from '@/lib/inventory/reportData'
import {
  grossProfit,
  missingCost,
  missingCostText,
  PROFIT_GROUP_LABEL,
  saleWarnings,
  stockCard,
  stockSummary,
  type ProfitGroup,
} from '@/lib/inventory/reports'

import styles from '../Reports.module.css'
import { InvoiceTable } from './InvoiceTable'
import { NxtTable } from './NxtTable'
import { ProfitChart, ProfitTable } from './ProfitTable'
import { ReportTotals } from './ReportTotals'
import { StockCardTable } from './StockCardTable'

export type ReportTab = 'nxt' | 'the-kho' | 'lai-gop' | 'mua-vao'

export type ReportBodyProps = {
  payload: Payload
  tab: ReportTab
  from: string
  to: string
  productId?: number
  group: ProfitGroup
  /** URL thẻ kho của một mã, cùng kỳ đang xem. */
  cardHref: (productId: number) => string
  /** URL Sổ kho lọc theo số chứng từ, cùng kỳ đang xem. */
  ledgerHref: (code: string) => string
}

/** Biểu đồ theo ngày tối đa 62 cột, dài hơn thì theo tháng. */
const CHART_DAYS_MAX = 62
const daySpan = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400_000) + 1

const sumOf = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((a, r) => a + f(r), 0)

function CostWarning({ skus }: { skus: string[] }) {
  if (!skus.length) return null
  return (
    <Notice tone="warn">
      Còn {skus.length} sản phẩm chưa có giá vốn đầu kỳ: {missingCostText(skus)}
    </Notice>
  )
}

/**
 * Phần dữ liệu của màn hình Báo cáo (nằm dưới Suspense, khung xương khi đang tải). Số liệu, cảnh báo và chữ giữ nguyên
 * như báo cáo cũ ở /nhanh/bao-cao, cùng hàm với file Excel: chỉ đổi khung, thêm ô tổng phía trên và biểu đồ lãi gộp.
 * Chỉ gọi sau `staffCtx` (dữ liệu có giá vốn).
 */
export async function ReportBody({
  payload,
  tab,
  from,
  to,
  productId,
  group,
  cardHref,
  ledgerHref,
}: ReportBodyProps) {
  if (tab === 'nxt') {
    const { opening, rows, products, costMissingIds } = await loadLedger(payload, { from, to })
    const summary = stockSummary(opening, rows, products)
    const s = (f: (r: (typeof summary)[number]) => number) => sumOf(summary, f)
    return (
      <>
        <ReportTotals
          label="Tổng của báo cáo"
          items={[
            {
              label: 'Tồn đầu kỳ',
              value: money(s((r) => r.openValue)),
              hint: `${qty(s((r) => r.openQty))} chiếc`,
            },
            {
              label: 'Nhập',
              value: money(s((r) => r.inValue)),
              hint: `${qty(s((r) => r.inQty))} chiếc`,
              tone: 'ok',
            },
            {
              label: 'Xuất',
              value: money(s((r) => r.outValue)),
              hint: `${qty(s((r) => r.outQty))} chiếc`,
              tone: 'danger',
            },
            {
              label: 'Tồn cuối kỳ',
              value: money(s((r) => r.closeValue)),
              hint: `${qty(s((r) => r.closeQty))} chiếc`,
            },
          ]}
        />
        <CostWarning skus={missingCost(summary, costMissingIds)} />
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Nhập – xuất – tồn</h2>
            {summary.length > 0 && (
              <span className={styles.headNote}>
                {qty(summary.length)} mã · bấm SKU để xem thẻ kho
              </span>
            )}
          </div>
          <NxtTable rows={summary} cardHref={cardHref} />
        </section>
      </>
    )
  }

  if (tab === 'lai-gop') {
    const [sales, losses] = await Promise.all([
      loadSaleLines(payload, { from, to }),
      loadLosses(payload, { from, to }),
    ])
    const data = grossProfit(sales.lines, losses, group)
    const { total } = data
    // Kỳ dài hơn 62 ngày: biểu đồ gộp theo tháng (như Tổng quan) cho khỏi quá nhiều cột; bảng vẫn theo ngày.
    const chartGroup = group === 'day' && daySpan(from, to) > CHART_DAYS_MAX ? 'month' : group
    const chartRows =
      chartGroup === group ? data.rows : grossProfit(sales.lines, losses, chartGroup).rows
    return (
      <>
        <ReportTotals
          label="Tổng của báo cáo"
          items={[
            { label: 'Doanh thu chưa VAT', value: money(total.revenue) },
            { label: 'Giá vốn', value: money(total.cogs) },
            { label: 'Lãi gộp', value: money(total.profit), tone: 'ok' },
            { label: 'Tỷ suất', value: pct(total.margin), hint: 'Lãi gộp / doanh thu chưa VAT' },
            {
              label: 'Lãi gộp sau hao hụt',
              value: money(data.afterLosses),
              hint: `Trừ xuất hủy ${money(data.writeOff)}, thiếu kiểm kê ${money(data.stocktakeDiff)}`,
            },
          ]}
        />
        {saleWarnings(sales).map((n) => (
          <Notice key={n} tone="warn">
            {n}
          </Notice>
        ))}
        {(chartGroup === 'day' || chartGroup === 'month') && (
          <ProfitChart rows={chartRows} group={chartGroup} from={from} to={to} />
        )}
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Lãi gộp theo {PROFIT_GROUP_LABEL[group].toLowerCase()}</h2>
          </div>
          <ProfitTable data={data} groupLabel={PROFIT_GROUP_LABEL[group]} />
        </section>
      </>
    )
  }

  if (tab === 'mua-vao') {
    const rows = await purchaseInvoices(payload, { from, to })
    return (
      <>
        <ReportTotals
          label="Tổng của bảng kê"
          items={[
            { label: 'Giá trị chưa thuế', value: money(sumOf(rows, (r) => r.amount)) },
            { label: 'Thuế GTGT', value: money(sumOf(rows, (r) => r.vatAmount)) },
            {
              label: 'Số hóa đơn',
              value: qty(new Set(rows.map((r) => r.docCode)).size),
              hint: 'Phiếu trả hàng mang số âm',
            },
          ]}
        />
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2>Bảng kê hóa đơn mua vào</h2>
            {rows.length > 0 && (
              <span className={styles.headNote}>
                {qty(rows.length)} dòng (mỗi phiếu × thuế suất)
              </span>
            )}
          </div>
          <InvoiceTable rows={rows} />
        </section>
      </>
    )
  }

  // Thẻ kho: không có mã thì Reports đã hiện lời nhắc chọn sản phẩm.
  if (productId === undefined) return null
  const { opening, rows, products, costMissingIds } = await loadLedger(payload, {
    from,
    to,
    productId,
  })
  const product = products.find((p) => p.id === productId)
  if (!product)
    return (
      <EmptyState
        title="Không tìm thấy sản phẩm này."
        body="Gõ SKU hoặc tên vào ô phía trên để chọn sản phẩm khác."
      />
    )
  const open = opening.get(productId) ?? { qty: 0, value: 0 }
  const lines = stockCard(open, rows)
  const last = lines.at(-1)
  return (
    <>
      <h2 className={styles.product}>
        <span className={styles.mono}>{product.sku}</span> {product.name}
      </h2>
      <ReportTotals
        label="Tổng của thẻ kho"
        items={[
          { label: 'Tồn đầu kỳ', value: qty(open.qty), hint: money(open.value) },
          {
            label: 'Nhập',
            value: qty(sumOf(lines, (l) => l.inQty)),
            hint: money(sumOf(lines, (l) => l.inValue)),
            tone: 'ok',
          },
          {
            label: 'Xuất',
            value: qty(sumOf(lines, (l) => l.outQty)),
            hint: money(sumOf(lines, (l) => l.outValue)),
            tone: 'danger',
          },
          {
            label: 'Tồn cuối kỳ',
            value: qty(last?.balanceQty ?? open.qty),
            hint: money(last?.balanceValue ?? open.value),
          },
        ]}
      />
      <CostWarning skus={costMissingIds.has(productId) ? [product.sku] : []} />
      <section className={styles.panel}>
        <div className={styles.panelHead}>
          <h2>Thẻ kho</h2>
          {lines.length > 0 && (
            <span className={styles.headNote}>
              {qty(lines.length)} dòng · bấm số chứng từ để mở sổ kho
            </span>
          )}
        </div>
        <StockCardTable open={open} lines={lines} ledgerHref={ledgerHref} />
      </section>
    </>
  )
}
