import Link from 'next/link'

import { DataTable, money, qty, type Column } from '@/components/staff/ui'
import type { StockSummaryRow } from '@/lib/inventory/reports'

import styles from '../Reports.module.css'

type NumKey = Exclude<keyof StockSummaryRow, 'productId' | 'sku' | 'name'>

/** 8 cột số theo thứ tự của báo cáo (và file Excel): SL rồi giá trị của tồn đầu, nhập, xuất, tồn cuối. */
const NUMS: { key: NumKey; header: string; value: boolean }[] = [
  { key: 'openQty', header: 'Tồn đầu kỳ (SL)', value: false },
  { key: 'openValue', header: 'Tồn đầu kỳ (giá trị)', value: true },
  { key: 'inQty', header: 'Nhập (SL)', value: false },
  { key: 'inValue', header: 'Nhập (giá trị)', value: true },
  { key: 'outQty', header: 'Xuất (SL)', value: false },
  { key: 'outValue', header: 'Xuất (giá trị)', value: true },
  { key: 'closeQty', header: 'Tồn cuối kỳ (SL)', value: false },
  { key: 'closeValue', header: 'Tồn cuối kỳ (giá trị)', value: true },
]

const show = (n: number, value: boolean) => (value ? money(n) : qty(n))

/** Bảng nhập – xuất – tồn: khóa cột SKU + Tên khi cuộn ngang, SKU dẫn tới thẻ kho của mã đó cùng kỳ. */
export function NxtTable({
  rows,
  cardHref,
}: {
  rows: StockSummaryRow[]
  cardHref: (productId: number) => string
}) {
  const columns: Column<StockSummaryRow>[] = [
    {
      key: 'sku',
      header: 'SKU',
      cell: (r) => (
        <Link
          href={cardHref(r.productId)}
          className={styles.skuLink}
          title={`Xem thẻ kho của ${r.sku}`}
        >
          {r.sku}
        </Link>
      ),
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
    ...NUMS.map((c): Column<StockSummaryRow> => ({
      key: c.key,
      header: c.header,
      align: 'right',
      cell: (r) => show(r[c.key], c.value),
    })),
  ]
  const sum = (k: NumKey) => rows.reduce((a, r) => a + r[k], 0)
  return (
    <div className={styles.lockTwo}>
      <DataTable
        caption="Bảng nhập xuất tồn"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.productId}
        stickyFirst
        empty={<p className={styles.empty}>Không có số liệu trong kỳ này.</p>}
        footer={
          <tr>
            <td colSpan={2}>Tổng cộng</td>
            {NUMS.map((c) => (
              <td key={c.key} className={styles.right}>
                {show(sum(c.key), c.value)}
              </td>
            ))}
          </tr>
        }
      />
    </div>
  )
}
