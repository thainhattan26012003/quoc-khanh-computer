import { DownloadSimple } from '@phosphor-icons/react/dist/ssr'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { Button, DataTable, EmptyState, FilterBar, Notice, PageHeader, Pagination, PeriodPicker, StatusBadge, dmyHm, money, qty, signedMoney, signedQty, type Column } from '@/components/staff/ui'
import { LEDGER_EXPORT_LIMIT, LEDGER_PAGE_SIZE, LEDGER_REASONS, ledgerRange, loadLedgerList, parseLedgerFilters, type LedgerListRow } from '@/lib/staff/ledgerList'
import type { ResolvedRange } from '@/lib/staff/period'
import type { StaffCtx } from '@/lib/staff/view'

import styles from '../LedgerList.module.css'
import { LedgerProductFilter } from './LedgerProductFilter'

const BASE = '/admin/kho/so-kho'
const EXPORT = '/api/staff/export/so-kho'
const DESCRIPTION = 'Mỗi lần tồn kho thay đổi là một dòng, mới nhất trước. Chỉ đọc: muốn sửa thì hủy phiếu và lập phiếu mới.'

type Filters = ReturnType<typeof parseLedgerFilters>

/** Tham số bộ lọc ngoài kỳ, theo thứ tự cố định (dùng chung cho URL màn hình và file Excel). */
function filterParams(f: Filters): [string, string][] {
  const out: [string, string][] = []
  if (f.productId !== undefined) out.push(['product', String(f.productId)])
  if (f.reason) out.push(['reason', f.reason])
  if (f.code) out.push(['code', f.code])
  if (f.showCancelled) out.push(['cancelled', '1'])
  return out
}

/** Tham số kỳ trên URL màn hình: bỏ khi là mặc định (tháng này). */
function rangeParams(range: ResolvedRange): [string, string][] {
  if (range.key === 'month') return []
  if (range.key === 'custom') return [['range', 'custom'], ['from', range.from], ['to', range.to]]
  return [['range', range.key]]
}

function hrefOf(range: ResolvedRange, f: Filters): string {
  const p = new URLSearchParams([...rangeParams(range), ...filterParams(f)])
  if (f.page > 1) p.set('page', String(f.page))
  return p.size ? `${BASE}?${p}` : BASE
}

const dash = <span className={styles.dash}>—</span>

/** Ô của dòng đã hủy: gạch ngang (`<s>`, chữ "Đã hủy" ở cột Lý do để không chỉ dựa vào màu và nét gạch). */
const cellOf = (r: LedgerListRow, node: ReactNode) => (r.cancelled ? <s className={styles.void}>{node}</s> : node)
const orDash = (r: LedgerListRow, v: number | null, f: (n: number) => string) => (v == null ? dash : cellOf(r, f(v)))

const COLUMNS: Column<LedgerListRow>[] = [
  {
    key: 'occurredAt',
    header: 'Thời điểm',
    cell: (r) => {
      const [day, time] = dmyHm(r.occurredAt).split(' ')
      return cellOf(
        r,
        <span className={styles.when}>
          <span>{day}</span>
          <span className={styles.whenTime}>{time}</span>
        </span>,
      )
    },
  },
  {
    key: 'doc',
    header: 'Chứng từ',
    cell: (r) =>
      r.docHref ? (
        cellOf(
          r,
          <Link href={r.docHref} className={styles.doc}>
            {r.docCode || '(chưa có số)'}
          </Link>,
        )
      ) : r.docCode ? (
        cellOf(r, <span className={styles.docText}>{r.docCode}</span>)
      ) : (
        dash
      ),
  },
  {
    key: 'product',
    header: 'Sản phẩm',
    cell: (r) =>
      cellOf(
        r,
        <span className={styles.prod} title={`${r.sku} ${r.name}`}>
          <span className={styles.prodSku}>{r.sku}</span>
          <span className={styles.prodName}>{r.name}</span>
        </span>,
      ),
  },
  {
    key: 'reason',
    header: 'Lý do',
    cell: (r) => (
      <span className={styles.reason}>
        {cellOf(r, r.reasonLabel)}
        {r.cancelled && <StatusBadge tone="neutral">Đã hủy</StatusBadge>}
      </span>
    ),
  },
  {
    key: 'qtyChange',
    header: 'Đổi',
    align: 'right',
    cell: (r) => cellOf(r, <span className={[styles.chg, r.cancelled ? '' : r.qtyChange > 0 ? styles.in : r.qtyChange < 0 ? styles.out : ''].filter(Boolean).join(' ')}>{signedQty(r.qtyChange)}</span>),
  },
  { key: 'unitCost', header: 'Đơn giá', align: 'right', cell: (r) => orDash(r, r.unitCost, money) },
  { key: 'valueChange', header: 'Giá trị đổi', align: 'right', cell: (r) => orDash(r, r.valueChange, signedMoney) },
  { key: 'qtyAfter', header: 'Tồn sau', align: 'right', cell: (r) => orDash(r, r.qtyAfter, qty) },
  { key: 'valueAfter', header: 'Giá trị sau', align: 'right', cell: (r) => orDash(r, r.valueAfter, money) },
]

/** Thân màn Sổ kho: đọc dữ liệu (nằm trong Suspense của view `LedgerList`). */
export async function LedgerBody({ ctx }: { ctx: StaffCtx }) {
  const range = ledgerRange(ctx.sp, ctx.now)
  const parsed = parseLedgerFilters(ctx.sp)
  const product =
    parsed.productId === undefined
      ? null
      : await ctx.payload.findByID({ collection: 'products', id: parsed.productId, depth: 0, overrideAccess: true, disableErrors: true, select: { sku: true, name: true } })
  // Mã không còn: bỏ lọc thay vì trả bảng trống khó hiểu.
  const f: Filters = product ? parsed : { ...parsed, productId: undefined }
  const data = await loadLedgerList(ctx.payload, { from: range.from, to: range.to, ...f, pageSize: LEDGER_PAGE_SIZE })

  const active = filterParams(f).length
  const tooMany = data.total > LEDGER_EXPORT_LIMIT
  const exportHref = `${EXPORT}?${new URLSearchParams([['from', range.from], ['to', range.to], ...filterParams(f)])}`
  // `download` và `prefetch` đi thẳng sang <Link>: trình duyệt tải file, không gọi trước endpoint dựng file.
  const fileLink: object = { download: '', prefetch: false }
  const keep = Object.fromEntries(filterParams(f))

  return (
    <>
      <PageHeader
        title="Sổ kho"
        description={DESCRIPTION}
        actions={
          tooMany ? (
            <Button icon={<DownloadSimple />} disabled aria-describedby="ledger-export-note">
              Tải Excel
            </Button>
          ) : (
            <Button href={exportHref} icon={<DownloadSimple />} {...fileLink}>
              Tải Excel
            </Button>
          )
        }
      />
      {(range.fellBack || tooMany) && (
        <div className={styles.notices}>
          {range.fellBack && <Notice tone="warn">Kỳ trong đường dẫn không hợp lệ (ngày sai, từ ngày sau đến ngày, ngày tương lai hoặc dài quá 366 ngày). Đang xem tháng này.</Notice>}
          {tooMany && (
            <Notice tone="warn">
              <span id="ledger-export-note">
                Kỳ này có {qty(data.total)} dòng, quá {qty(LEDGER_EXPORT_LIMIT)} dòng nên không tải Excel được. Chọn kỳ ngắn hơn hoặc lọc theo sản phẩm, lý do.
              </span>
            </Notice>
          )}
        </div>
      )}
      <div className={styles.period}>
        <PeriodPicker range={range} keep={keep} presets={['today', '7d', 'month', 'last-month', 'quarter', 'custom']} />
      </div>
      <FilterBar resetHref={hrefOf(range, { showCancelled: false, page: 1 })} active={active}>
        {rangeParams(range).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        <LedgerProductFilter key={product ? product.id : 'none'} selected={product ? { id: product.id, sku: product.sku, name: product.name } : null} />
        <label>
          Lý do
          <select name="reason" defaultValue={f.reason ?? ''}>
            <option value="">Tất cả</option>
            {Object.entries(LEDGER_REASONS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.code}>
          Chứng từ
          <input type="search" name="code" defaultValue={f.code ?? ''} placeholder="Số phiếu hoặc mã đơn" maxLength={60} />
        </label>
        <div className={styles.checkWrap}>
          <label className={styles.check}>
            <input type="checkbox" name="cancelled" value="1" defaultChecked={f.showCancelled} />
            Hiện dòng đã hủy
          </label>
        </div>
      </FilterBar>
      <section className={styles.panel}>
        <DataTable
          caption="Sổ kho, mới nhất trước"
          columns={COLUMNS}
          rows={data.rows}
          rowKey={(r) => r.id}
          empty={
            active > 0 ? (
              <EmptyState title="Không có dòng nào khớp bộ lọc." body="Đổi kỳ hoặc xóa lọc để xem các dòng khác." />
            ) : (
              <EmptyState title="Chưa có dòng sổ kho nào trong kỳ này." body="Sổ kho có dòng mới khi một phiếu kho được ghi sổ hoặc một đơn hàng được chốt." />
            )
          }
        />
        <Pagination page={f.page} pageSize={LEDGER_PAGE_SIZE} total={data.total} hrefFor={(p) => hrefOf(range, { ...f, page: p })} />
      </section>
    </>
  )
}
