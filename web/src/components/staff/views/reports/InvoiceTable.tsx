import { DataTable, money, type Column } from '@/components/staff/ui'
import type { InvoiceRow } from '@/lib/inventory/reports'

import styles from '../Reports.module.css'

type Row = InvoiceRow & { key: number }

/** Bảng kê hóa đơn mua vào: mỗi phiếu × thuế suất một hàng; phiếu trả hàng NCC mang số âm. */
export function InvoiceTable({ rows }: { rows: InvoiceRow[] }) {
  const keyed: Row[] = rows.map((r, i) => ({ ...r, key: i }))
  const columns: Column<Row>[] = [
    {
      key: 'doc',
      header: 'Phiếu kho',
      cell: (r) => <span className={styles.mono}>{r.docCode}</span>,
    },
    { key: 'symbol', header: 'Ký hiệu', cell: (r) => r.invoiceSymbol },
    { key: 'no', header: 'Số hóa đơn', cell: (r) => r.invoiceNo },
    { key: 'date', header: 'Ngày HĐ', cell: (r) => r.invoiceDate },
    {
      key: 'supplier',
      header: 'Người bán',
      cell: (r) => (
        <span className={styles.name} title={r.supplier}>
          {r.supplier}
        </span>
      ),
    },
    { key: 'tax', header: 'Mã số thuế', cell: (r) => r.taxCode },
    { key: 'amount', header: 'Giá trị chưa thuế', align: 'right', cell: (r) => money(r.amount) },
    { key: 'rate', header: 'Thuế suất', align: 'right', cell: (r) => `${r.vatRate}%` },
    { key: 'vat', header: 'Thuế GTGT', align: 'right', cell: (r) => money(r.vatAmount) },
  ]
  const sum = (f: (r: InvoiceRow) => number) => rows.reduce((a, r) => a + f(r), 0)
  return (
    <DataTable
      caption="Bảng kê mua vào"
      columns={columns}
      rows={keyed}
      rowKey={(r) => r.key}
      capHeight={false}
      empty={<p className={styles.empty}>Không có phiếu nhập trong kỳ này.</p>}
      footer={
        <tr>
          <td colSpan={6}>Tổng cộng</td>
          <td className={styles.right}>{money(sum((r) => r.amount))}</td>
          <td />
          <td className={styles.right}>{money(sum((r) => r.vatAmount))}</td>
        </tr>
      }
    />
  )
}
