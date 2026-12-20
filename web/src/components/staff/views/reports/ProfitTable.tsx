import { BarChart, DataTable, dmy, money, pct, type Column } from '@/components/staff/ui'
import { COGS_ADJUST_LABEL, type GrossProfit, type ProfitRow } from '@/lib/inventory/reports'

import styles from '../Reports.module.css'

const MONEY_COLS: { key: 'revenue' | 'cogs' | 'profit'; header: string }[] = [
  { key: 'revenue', header: 'Doanh thu chưa VAT' },
  { key: 'cogs', header: 'Giá vốn' },
  { key: 'profit', header: 'Lãi gộp' },
]

/** Bảng lãi gộp: doanh thu chưa VAT − giá vốn, kèm hao hụt (xuất hủy, thiếu kiểm kê) ở hàng cuối. */
export function ProfitTable({ data, groupLabel }: { data: GrossProfit; groupLabel: string }) {
  const { rows, total } = data
  const columns: Column<ProfitRow>[] = [
    {
      key: 'label',
      header: groupLabel,
      cell: (r) => <span className={styles.name}>{r.label}</span>,
    },
    ...MONEY_COLS.map((c): Column<ProfitRow> => ({
      key: c.key,
      header: c.header,
      align: 'right',
      cell: (r) => money(r[c.key]),
    })),
    { key: 'margin', header: 'Tỷ suất', align: 'right', cell: (r) => pct(r.margin) },
  ]
  return (
    <DataTable
      caption="Bảng lãi gộp"
      columns={columns}
      rows={rows}
      rowKey={(r) => r.key}
      empty={<p className={styles.empty}>Không có đơn bán trong kỳ này.</p>}
      footer={
        <>
          <tr>
            <td>{total.label}</td>
            {MONEY_COLS.map((c) => (
              <td key={c.key} className={styles.right}>
                {money(total[c.key])}
              </td>
            ))}
            <td className={styles.right}>{pct(total.margin)}</td>
          </tr>
          {data.cogsAdjust !== 0 && (
            <tr>
              <td colSpan={2}>Trong đó: {COGS_ADJUST_LABEL}</td>
              <td className={styles.right}>{money(data.cogsAdjust)}</td>
              <td colSpan={2} />
            </tr>
          )}
          <tr>
            <td colSpan={3}>Trừ: xuất hủy</td>
            <td className={styles.right}>{money(data.writeOff)}</td>
            <td />
          </tr>
          <tr>
            <td colSpan={3}>Trừ: thiếu hụt kiểm kê (thừa ghi âm)</td>
            <td className={styles.right}>{money(data.stocktakeDiff)}</td>
            <td />
          </tr>
          <tr>
            <td colSpan={3}>Lãi gộp sau hao hụt</td>
            <td className={styles.right}>{money(data.afterLosses)}</td>
            <td />
          </tr>
        </>
      }
    />
  )
}

const DAY_MS = 86400_000
const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10)
const nextMonth = (ym: string) => {
  const [y, m] = ym.split('-').map(Number)
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7)
}

/**
 * Mốc của biểu đồ: mọi ngày (hoặc mọi tháng) trong kỳ, ngày không bán là 0, để khoảng cách trên trục đúng thời gian.
 * Kỳ không có đơn nào thì rỗng (biểu đồ hiện "Không có số liệu").
 */
export function chartData(rows: ProfitRow[], group: 'day' | 'month', from: string, to: string) {
  if (!rows.length) return []
  const by = new Map(rows.map((r) => [r.key, r]))
  const keys: string[] = []
  if (group === 'day') for (let d = from; d <= to; d = addDays(d, 1)) keys.push(d)
  else for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = nextMonth(m)) keys.push(m)
  return keys.map((k) => ({
    label:
      group === 'day' ? `${k.slice(8, 10)}/${k.slice(5, 7)}` : `${k.slice(5, 7)}/${k.slice(0, 4)}`,
    a: by.get(k)?.revenue ?? 0,
    b: by.get(k)?.profit ?? 0,
  }))
}

/** Biểu đồ cột doanh thu chưa VAT + đường lãi gộp theo ngày/tháng (chung một trục), kèm "Xem dạng bảng". */
export function ProfitChart({
  rows,
  group,
  from,
  to,
}: {
  rows: ProfitRow[]
  group: 'day' | 'month'
  from: string
  to: string
}) {
  const unit = group === 'day' ? 'ngày' : 'tháng'
  return (
    <section className={styles.panel} aria-labelledby="profit-chart-h">
      <div className={styles.panelHead}>
        <h2 id="profit-chart-h">Doanh thu chưa VAT và lãi gộp theo {unit}</h2>
      </div>
      <BarChart
        data={chartData(rows, group, from, to)}
        aLabel="Doanh thu chưa VAT"
        bLabel="Lãi gộp"
        format={money}
        labelHeader={group === 'day' ? 'Ngày' : 'Tháng'}
        summary={`Doanh thu chưa VAT và lãi gộp theo ${unit}, ${dmy(from)} – ${dmy(to)}`}
      />
    </section>
  )
}
