import { DownloadSimple } from '@phosphor-icons/react/dist/ssr'
import type { AdminViewServerProps } from 'payload'

import { Button, DataTable, EmptyState, FilterBar, PageHeader, Pagination, StatusBadge, Tabs, dmy, money, qty, type Column, type Tone } from '@/components/staff/ui'
import { STOCK_STATUS_LABEL } from '@/lib/excel/stockSheet'
import { loadStockList, parseStockQuery, type StockFilter, type StockQuery, type StockRow, type StockSort } from '@/lib/staff/stockList'
import { StaffView, staffCtx } from '@/lib/staff/view'
import { SelectBar } from './stock/SelectBar'
import styles from './StockList.module.css'

const BASE = '/admin/kho/ton-kho'
const EXPORT = '/api/staff/export/ton-kho'
const TABLE_ID = 'stock-table'

const TABS: { key: StockFilter; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'low', label: 'Sắp hết' },
  { key: 'out', label: 'Hết hàng' },
  { key: 'negative', label: 'Tồn âm' },
  { key: 'slow', label: 'Tồn lâu' },
  { key: 'no-cost', label: 'Chưa có giá vốn' },
]

const STATUS_TONE: Record<StockRow['status'], Tone> = { ok: 'ok', low: 'warn', out: 'danger', negative: 'danger' }

/** URL của một trạng thái màn hình (hay của file xuất); bỏ giá trị mặc định cho gọn. */
function hrefOf(base: string, q: StockQuery): string {
  const p = new URLSearchParams()
  if (q.filter !== 'all') p.set('filter', q.filter)
  if (q.categoryId !== undefined) p.set('category', String(q.categoryId))
  if (q.q) p.set('q', q.q)
  if (q.sort !== 'sku') p.set('sort', q.sort)
  if (q.dir !== 'asc') p.set('dir', q.dir)
  if (q.page > 1) p.set('page', String(q.page))
  return p.size ? `${base}?${p}` : base
}

const COLUMNS: Column<StockRow>[] = [
  {
    key: 'pick',
    header: 'Chọn',
    width: '56px',
    cell: (r) => (
      <label className={styles.pick}>
        <input type="checkbox" data-stock-pick="" value={r.id} aria-label={`Chọn ${r.sku}`} />
      </label>
    ),
  },
  { key: 'sku', header: 'SKU', sortable: true, cell: (r) => <span className={styles.sku}>{r.sku}</span> },
  {
    key: 'name',
    header: 'Tên hàng',
    sortable: true,
    cell: (r) => (
      <span className={styles.name} title={r.name}>
        {r.name}
      </span>
    ),
  },
  { key: 'stockQty', header: 'Tồn', align: 'right', sortable: true, cell: (r) => <span className={r.stockQty <= 0 ? styles.neg : undefined}>{qty(r.stockQty)}</span> },
  { key: 'avgCost', header: 'Giá vốn BQ', align: 'right', cell: (r) => (r.costMissing ? <StatusBadge tone="warn">Chưa có</StatusBadge> : money(r.avgCost)) },
  { key: 'stockValue', header: 'Giá trị tồn', align: 'right', sortable: true, cell: (r) => (r.costMissing ? <span className={styles.muted}>—</span> : money(r.stockValue)) },
  { key: 'sold30', header: 'Bán 30 ngày', align: 'right', cell: (r) => qty(r.sold30) },
  {
    key: 'daysLeft',
    header: 'Đủ bán',
    align: 'right',
    sortable: true,
    cell: (r) => (r.daysLeft == null ? <span className={styles.muted}>—</span> : r.daysLeft === 0 ? <span className={styles.neg}>Hết</span> : `${qty(r.daysLeft)} ngày`),
  },
  { key: 'lastOutAt', header: 'Xuất cuối', align: 'right', sortable: true, cell: (r) => (r.lastOutAt ? dmy(r.lastOutAt) : <span className={styles.muted}>—</span>) },
  {
    key: 'status',
    header: 'Tình trạng',
    cell: (r) => (
      <span className={styles.badges}>
        <StatusBadge tone={STATUS_TONE[r.status]}>{STOCK_STATUS_LABEL[r.status]}</StatusBadge>
        {r.slow && <StatusBadge tone="neutral">Tồn lâu</StatusBadge>}
      </span>
    ),
  },
]

/** Tồn kho (`/admin/kho/ton-kho`): mỗi mã một dòng, tab theo tình trạng, lọc danh mục/tìm, chọn mã để lập phiếu. */
export async function StockList(props: AdminViewServerProps) {
  const ctx = await staffCtx(props)
  const q = parseStockQuery(ctx.sp)
  const [data, categories] = await Promise.all([
    loadStockList(ctx.payload, q, ctx.now),
    ctx.payload.find({ collection: 'categories', limit: 0, pagination: false, depth: 0, sort: 'name', overrideAccess: true, select: { name: true } }),
  ])
  // Đổi tab, lọc, sắp xếp thì về trang 1.
  const scope: StockQuery = { ...q, page: 1 }
  const sortHref = (key: string) => {
    const sort = key as StockSort
    return hrefOf(BASE, { ...scope, sort, dir: q.sort === sort && q.dir === 'asc' ? 'desc' : 'asc' })
  }
  const active = (q.q ? 1 : 0) + (q.categoryId !== undefined ? 1 : 0)
  const rows = data.rows
  // `download` và `prefetch` không có trong kiểu của Button nhưng được chuyển tiếp sang <Link>: `download` để Link
  // không chặn cú bấm (trình duyệt tải file), `prefetch: false` để không gọi trước endpoint dựng file.
  const fileLink: object = { download: '', prefetch: false }

  return (
    <StaffView props={props} title="Tồn kho">
      <div className={styles.page}>
        <PageHeader
          title="Tồn kho"
          description={`${qty(data.totals.skus)} mã · ${qty(data.totals.qty)} chiếc · ${money(data.totals.value)} theo giá vốn bình quân`}
          actions={
            <Button href={hrefOf(EXPORT, scope)} icon={<DownloadSimple />} {...fileLink}>
              Tải Excel
            </Button>
          }
        />
        <Tabs
          label="Lọc theo tình trạng tồn"
          active={q.filter}
          items={TABS.map((t) => ({ key: t.key, label: t.label, count: data.counts[t.key], href: hrefOf(BASE, { ...scope, filter: t.key }) }))}
        />
        <FilterBar resetHref={hrefOf(BASE, { ...parseStockQuery({}), filter: q.filter })} active={active}>
          {q.filter !== 'all' && <input type="hidden" name="filter" value={q.filter} />}
          {q.sort !== 'sku' && <input type="hidden" name="sort" value={q.sort} />}
          {q.dir !== 'asc' && <input type="hidden" name="dir" value={q.dir} />}
          <label>
            Danh mục
            <select name="category" defaultValue={q.categoryId ?? ''}>
              <option value="">Tất cả</option>
              {categories.docs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.search}>
            Tìm
            <input type="search" name="q" defaultValue={q.q ?? ''} placeholder="SKU hoặc tên hàng" maxLength={60} />
          </label>
        </FilterBar>
        <section className={styles.panel} id={TABLE_ID} aria-label="Danh sách tồn kho">
          <DataTable
            caption="Bảng tồn kho"
            columns={COLUMNS}
            rows={rows}
            rowKey={(r) => r.id}
            rowHref={(r) => `/admin/bao-cao?tab=the-kho&product=${r.id}`}
            stickyFirst
            sort={{ key: q.sort, dir: q.dir, hrefFor: sortHref }}
            empty={
              active > 0 || q.filter !== 'all' ? (
                <EmptyState title="Không có mã nào khớp bộ lọc này." body="Đổi tab hoặc xóa lọc để xem các mã khác." />
              ) : (
                <EmptyState title="Chưa có sản phẩm nào." body="Thêm sản phẩm trong Hàng hóa, rồi nhập tồn đầu kỳ bằng phiếu kho." />
              )
            }
            footer={
              <tr>
                <td />
                <td colSpan={2}>Cộng {qty(rows.length)} mã trên trang</td>
                <td className={styles.num}>{qty(rows.reduce((s, r) => s + r.stockQty, 0))}</td>
                <td />
                <td className={styles.num}>{money(rows.reduce((s, r) => s + r.stockValue, 0))}</td>
                <td colSpan={4} />
              </tr>
            }
          />
          <Pagination page={q.page} pageSize={q.pageSize} total={data.total} unit="mã" hrefFor={(p) => hrefOf(BASE, { ...q, page: p })} />
        </section>
        <SelectBar key={hrefOf(BASE, q)} tableId={TABLE_ID} count={rows.length} />
      </div>
    </StaffView>
  )
}
