import Link from 'next/link'

import { DataTable, money, qty, type Column } from '@/components/staff/ui'
import type { StockCardLine } from '@/lib/inventory/reports'

import styles from '../Reports.module.css'

/** Hàng đầu "Tồn đầu kỳ" chỉ có hai cột tồn; các hàng sau là dòng thẻ kho. */
type Row =
  | { key: number; open: true; balanceQty: number; balanceValue: number }
  | ({ key: number; open: false } & StockCardLine)

const unitNf = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })
/**
 * Đơn giá vốn giữ 2 số lẻ như sổ kho và file Excel (roundUnit), nên không dùng `money` (làm tròn đến đồng).
 * Cách viết như formatVnd: `1.000.000,67₫`, số âm dùng `−`.
 */
function unitCost(n: number): string {
  const s = unitNf.format(Math.abs(n))
  return `${n < 0 && s !== '0' ? '−' : ''}${s}₫`
}

const num = (pick: (l: StockCardLine) => number, f: (n: number) => string) => (r: Row) =>
  r.open ? null : f(pick(r))

/** Thẻ kho một mã: số chứng từ dẫn tới Sổ kho lọc theo chứng từ đó. */
export function StockCardTable({
  open,
  lines,
  ledgerHref,
}: {
  open: { qty: number; value: number }
  lines: StockCardLine[]
  ledgerHref: (code: string) => string
}) {
  const rows: Row[] = [
    { key: 0, open: true, balanceQty: open.qty, balanceValue: open.value },
    ...lines.map((l, i) => ({ key: i + 1, open: false as const, ...l })),
  ]
  const columns: Column<Row>[] = [
    { key: 'date', header: 'Ngày', cell: (r) => (r.open ? null : r.date) },
    {
      key: 'doc',
      header: 'Chứng từ',
      cell: (r) =>
        r.open || !r.docCode ? null : (
          <Link href={ledgerHref(r.docCode)} className={styles.codeLink}>
            {r.docCode}
          </Link>
        ),
    },
    {
      key: 'desc',
      header: 'Diễn giải',
      cell: (r) =>
        r.open ? <b>Tồn đầu kỳ</b> : <span className={styles.desc}>{r.description}</span>,
    },
    { key: 'inQty', header: 'Nhập (SL)', align: 'right', cell: num((l) => l.inQty, qty) },
    { key: 'outQty', header: 'Xuất (SL)', align: 'right', cell: num((l) => l.outQty, qty) },
    {
      key: 'unitCost',
      header: 'Đơn giá vốn',
      align: 'right',
      cell: num((l) => l.unitCost, unitCost),
    },
    {
      key: 'inValue',
      header: 'Nhập (giá trị)',
      align: 'right',
      cell: num((l) => l.inValue, money),
    },
    {
      key: 'outValue',
      header: 'Xuất (giá trị)',
      align: 'right',
      cell: num((l) => l.outValue, money),
    },
    { key: 'balanceQty', header: 'Tồn (SL)', align: 'right', cell: (r) => qty(r.balanceQty) },
    {
      key: 'balanceValue',
      header: 'Tồn (giá trị)',
      align: 'right',
      cell: (r) => money(r.balanceValue),
    },
  ]
  return (
    <DataTable caption="Thẻ kho" columns={columns} rows={rows} rowKey={(r) => r.key} empty={null} />
  )
}
