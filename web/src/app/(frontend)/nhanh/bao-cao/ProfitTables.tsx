import { COGS_ADJUST_LABEL, type GrossProfit, type InvoiceRow, type ProfitRow } from '@/lib/inventory/reports'

import styles from './ReportPage.module.css'

const nf = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })
const pct = new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 1 })
const fmt = (n: number) => nf.format(n)
const margin = (m: number | null) => (m === null ? '–' : pct.format(m))

/** Lãi gộp: doanh thu chưa VAT − giá vốn, kèm hao hụt (xuất hủy, thiếu kiểm kê) ở cuối bảng. */
export function Profit({ data, groupLabel }: { data: GrossProfit; groupLabel: string }) {
  const { rows, total } = data
  const cells = (r: ProfitRow) =>
    [fmt(r.revenue), fmt(r.cogs), fmt(r.profit), margin(r.margin)].map((t, i) => (
      <td key={i} className={styles.num}>
        {t}
      </td>
    ))
  return (
    <div className={styles.scroll} role="region" aria-label="Bảng lãi gộp" tabIndex={0}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>{groupLabel}</th>
            {['Doanh thu chưa VAT', 'Giá vốn', 'Lãi gộp', 'Tỷ suất'].map((h) => (
              <th key={h} className={styles.num}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <td>{r.label}</td>
              {cells(r)}
            </tr>
          ))}
          {!rows.length && (
            <tr>
              <td colSpan={5}>Không có đơn bán trong kỳ này.</td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr>
            <td>{total.label}</td>
            {cells(total)}
          </tr>
          {data.cogsAdjust !== 0 && (
            <tr>
              <td colSpan={2}>Trong đó: {COGS_ADJUST_LABEL}</td>
              <td className={styles.num}>{fmt(data.cogsAdjust)}</td>
              <td colSpan={2} />
            </tr>
          )}
          <tr>
            <td colSpan={3}>Trừ: xuất hủy</td>
            <td className={styles.num}>{fmt(data.writeOff)}</td>
            <td />
          </tr>
          <tr>
            <td colSpan={3}>Trừ: thiếu hụt kiểm kê (thừa ghi âm)</td>
            <td className={styles.num}>{fmt(data.stocktakeDiff)}</td>
            <td />
          </tr>
          <tr>
            <td colSpan={3}>Lãi gộp sau hao hụt</td>
            <td className={styles.num}>{fmt(data.afterLosses)}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

/** Bảng kê hóa đơn mua vào: mỗi phiếu × thuế suất một hàng. */
export function Invoices({ rows }: { rows: InvoiceRow[] }) {
  const sum = (f: (r: InvoiceRow) => number) => rows.reduce((a, r) => a + f(r), 0)
  return (
    <div className={styles.scroll} role="region" aria-label="Bảng kê mua vào" tabIndex={0}>
      <table className={styles.table}>
        <thead>
          <tr>
            {['Phiếu kho', 'Ký hiệu', 'Số hóa đơn', 'Ngày HĐ', 'Người bán', 'Mã số thuế'].map((h) => (
              <th key={h}>{h}</th>
            ))}
            {['Giá trị chưa thuế', 'Thuế suất', 'Thuế GTGT'].map((h) => (
              <th key={h} className={styles.num}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td>{r.docCode}</td>
              <td>{r.invoiceSymbol}</td>
              <td>{r.invoiceNo}</td>
              <td>{r.invoiceDate}</td>
              <td>{r.supplier}</td>
              <td>{r.taxCode}</td>
              <td className={styles.num}>{fmt(r.amount)}</td>
              <td className={styles.num}>{r.vatRate}%</td>
              <td className={styles.num}>{fmt(r.vatAmount)}</td>
            </tr>
          ))}
          {!rows.length && (
            <tr>
              <td colSpan={9}>Không có phiếu nhập trong kỳ này.</td>
            </tr>
          )}
        </tbody>
        {rows.length > 0 && (
          <tfoot>
            <tr>
              <td colSpan={6}>Tổng cộng</td>
              <td className={styles.num}>{fmt(sum((r) => r.amount))}</td>
              <td />
              <td className={styles.num}>{fmt(sum((r) => r.vatAmount))}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}
