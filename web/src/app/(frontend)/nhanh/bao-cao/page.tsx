import config from '@payload-config'
import { headers } from 'next/headers'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { getPayload } from 'payload'

import { loadLedger, loadLosses, loadSaleLines, purchaseInvoices } from '@/lib/inventory/reportData'
import { grossProfit, missingCost, PROFIT_GROUP_LABEL, PROFIT_GROUPS, profitGroupOf, missingCostText, parsePeriod, saleWarnings, stockCard, stockSummary, type StockCardLine, type StockSummaryRow } from '@/lib/inventory/reports'

import { Invoices, Profit } from './ProfitTables'
import { ReportFilters } from './ReportFilters'
import styles from './ReportPage.module.css'

export const metadata = { title: 'Báo cáo kho', robots: { index: false, follow: false } }

const TABS = [
  { key: 'nxt', label: 'Nhập – xuất – tồn', file: 'nhap-xuat-ton' },
  { key: 'the-kho', label: 'Thẻ kho', file: 'the-kho' },
  { key: 'lai-gop', label: 'Lãi gộp', file: 'lai-gop' },
  { key: 'mua-vao', label: 'Mua vào (bảng kê)', file: 'bang-ke-mua-vao' },
] as const
type TabKey = (typeof TABS)[number]['key']

type SearchParams = Record<string, string | string[] | undefined>
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
const nf = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 })
const fmt = (n: number) => nf.format(n)

const qs = (o: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(o).filter((e): e is [string, string | number] => e[1] !== undefined && e[1] !== '').map(([k, v]) => [k, String(v)])).toString()

function Nxt({ rows }: { rows: StockSummaryRow[] }) {
  const sum = (f: (r: StockSummaryRow) => number) => rows.reduce((a, r) => a + f(r), 0)
  return (
    <div className={styles.scroll} role="region" aria-label="Bảng nhập xuất tồn" tabIndex={0}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th rowSpan={2}>SKU</th>
            <th rowSpan={2}>Tên hàng</th>
            <th colSpan={2}>Tồn đầu kỳ</th>
            <th colSpan={2}>Nhập</th>
            <th colSpan={2}>Xuất</th>
            <th colSpan={2}>Tồn cuối kỳ</th>
          </tr>
          <tr>
            {['SL', 'Giá trị', 'SL', 'Giá trị', 'SL', 'Giá trị', 'SL', 'Giá trị'].map((h, i) => (
              <th key={i} className={styles.num}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.productId}>
              <td className={styles.sku}>{r.sku}</td>
              <td>{r.name}</td>
              {[r.openQty, r.openValue, r.inQty, r.inValue, r.outQty, r.outValue, r.closeQty, r.closeValue].map((n, i) => (
                <td key={i} className={styles.num}>
                  {fmt(n)}
                </td>
              ))}
            </tr>
          ))}
          {!rows.length && (
            <tr>
              <td colSpan={10}>Không có số liệu trong kỳ này.</td>
            </tr>
          )}
        </tbody>
        {rows.length > 0 && (
          <tfoot>
            <tr>
              <td colSpan={2}>Tổng cộng</td>
              {[sum((r) => r.openQty), sum((r) => r.openValue), sum((r) => r.inQty), sum((r) => r.inValue), sum((r) => r.outQty), sum((r) => r.outValue), sum((r) => r.closeQty), sum((r) => r.closeValue)].map((n, i) => (
                <td key={i} className={styles.num}>
                  {fmt(n)}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}

function Card({ open, lines }: { open: { qty: number; value: number }; lines: StockCardLine[] }) {
  return (
    <div className={styles.scroll} role="region" aria-label="Thẻ kho" tabIndex={0}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th>Ngày</th>
            <th>Chứng từ</th>
            <th>Diễn giải</th>
            {['Nhập (SL)', 'Xuất (SL)', 'Đơn giá vốn', 'Nhập (giá trị)', 'Xuất (giá trị)', 'Tồn (SL)', 'Tồn (giá trị)'].map((h) => (
              <th key={h} className={styles.num}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td colSpan={8}>Tồn đầu kỳ</td>
            <td className={styles.num}>{fmt(open.qty)}</td>
            <td className={styles.num}>{fmt(open.value)}</td>
          </tr>
          {lines.map((l, i) => (
            <tr key={i}>
              <td>{l.date}</td>
              <td>{l.docCode}</td>
              <td>{l.description}</td>
              {[l.inQty, l.outQty, l.unitCost, l.inValue, l.outValue, l.balanceQty, l.balanceValue].map((n, j) => (
                <td key={j} className={styles.num}>
                  {fmt(n)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

async function ReportContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
  // Auth first, as the other staff pages do: headers() is the dynamic access that makes the rest request-time.
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user) redirect('/admin/login')
  const sp = await searchParams

  const tab: TabKey = TABS.find((t) => t.key === one(sp.tab))?.key ?? 'nxt'
  const spec = TABS.find((t) => t.key === tab)!
  const now = new Date()
  const parsed = parsePeriod(one(sp.from), one(sp.to), now)
  const bad = 'error' in parsed
  // Bad dates fall back to the default period (the current month), which always parses.
  const { from, to } = 'error' in parsed ? (parsePeriod(undefined, undefined, now) as { from: string; to: string }) : parsed

  const productRaw = one(sp.product)
  const productId = productRaw && /^\d{1,9}$/.test(productRaw) ? Number(productRaw) : undefined
  const group = profitGroupOf(one(sp.group)) ?? 'day'
  const excelHref = (extra: Record<string, number | string | undefined> = {}) => `/api/stock-movements/reports/${spec.file}?${qs({ from, to, ...extra })}`

  let body: React.ReactNode = null
  let warning: string[] = []
  let notes: string[] = []
  let download: string | null = null
  let heading = ''
  let picker: React.ReactNode = null

  if (tab === 'nxt') {
    const { opening, rows, products, costMissingIds } = await loadLedger(payload, { from, to })
    const summary = stockSummary(opening, rows, products)
    warning = missingCost(summary, costMissingIds)
    body = <Nxt rows={summary} />
    download = excelHref()
  } else if (tab === 'lai-gop') {
    const [sales, losses] = await Promise.all([loadSaleLines(payload, { from, to }), loadLosses(payload, { from, to })])
    notes = saleWarnings(sales)
    body = <Profit data={grossProfit(sales.lines, losses, group)} groupLabel={PROFIT_GROUP_LABEL[group]} />
    download = excelHref({ group })
    picker = (
      <nav aria-label="Gộp lãi gộp theo" className={styles.tabs}>
        {PROFIT_GROUPS.map((g) => (
          <Link key={g} href={`/nhanh/bao-cao?${qs({ tab, from, to, group: g })}`} className={`${styles.tab} ${g === group ? styles.tabOn : ''}`} aria-current={g === group ? 'true' : undefined}>
            {PROFIT_GROUP_LABEL[g]}
          </Link>
        ))}
      </nav>
    )
  } else if (tab === 'mua-vao') {
    body = <Invoices rows={await purchaseInvoices(payload, { from, to })} />
    download = excelHref()
  } else {
    const q = (one(sp.q) ?? '').trim().slice(0, 60)
    if (productId !== undefined) {
      const { opening, rows, products, costMissingIds } = await loadLedger(payload, { from, to, productId })
      const product = products.find((p) => p.id === productId)
      if (product) {
        const open = opening.get(productId) ?? { qty: 0, value: 0 }
        heading = `${product.sku} – ${product.name}`
        if (costMissingIds.has(productId)) warning = [product.sku]
        body = <Card open={open} lines={stockCard(open, rows)} />
        download = excelHref({ product: productId })
      } else {
        body = <p className={styles.muted}>Không tìm thấy sản phẩm này.</p>
      }
    }
    const hits = q
      ? (
          await payload.find({
            collection: 'products',
            where: { or: [{ sku: { like: q } }, { name: { like: q } }] },
            limit: 20,
            depth: 0,
            sort: 'sku',
            select: { sku: true, name: true },
            overrideAccess: true,
          })
        ).docs
      : []
    picker = (
      <>
        <form method="get" className={styles.filters}>
          <input type="hidden" name="tab" value="the-kho" />
          <input type="hidden" name="from" value={from} />
          <input type="hidden" name="to" value={to} />
          <label className={styles.field}>
            Tìm sản phẩm (SKU hoặc tên)
            <input type="search" name="q" defaultValue={q} />
          </label>
          <button type="submit" className={`${styles.btn} ${styles.btnAlt}`}>
            Tìm
          </button>
        </form>
        {q && !hits.length && <p className={styles.muted}>Không có sản phẩm khớp “{q}”.</p>}
        {hits.length > 0 && (
          <ul className={styles.hits}>
            {hits.map((p) => (
              <li key={p.id}>
                <Link className={styles.hit} href={`/nhanh/bao-cao?${qs({ tab: 'the-kho', from, to, product: p.id })}`}>
                  <span className={styles.sku}>{p.sku}</span>
                  <span>{p.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {productId === undefined && !q && <p className={styles.muted}>Chọn một sản phẩm để xem thẻ kho.</p>}
      </>
    )
  }

  return (
    <section className={styles.wrap}>
      <h1 className={styles.title}>Báo cáo kho</h1>
      <nav aria-label="Loại báo cáo" className={styles.tabs}>
        {TABS.map((t) => (
          <Link key={t.key} href={`/nhanh/bao-cao?${qs({ tab: t.key, from, to, product: t.key === 'the-kho' ? productId : undefined })}`} className={`${styles.tab} ${t.key === tab ? styles.tabOn : ''}`} aria-current={t.key === tab ? 'page' : undefined}>
            {t.label}
          </Link>
        ))}
      </nav>
      <ReportFilters tab={tab} from={from} to={to} product={tab === 'the-kho' ? productId : undefined} group={tab === 'lai-gop' ? group : undefined} />
      {bad && <p className={styles.warn}>Ngày không hợp lệ: đang hiển thị tháng hiện tại.</p>}
      {picker}
      {heading && <h2 style={{ fontSize: 18, margin: 0 }}>{heading}</h2>}
      {warning.length > 0 && (
        <p className={styles.warn} role="status">
          Còn {warning.length} sản phẩm chưa có giá vốn đầu kỳ: {missingCostText(warning)}
        </p>
      )}
      {notes.map((n) => (
        <p key={n} className={styles.warn} role="status">
          {n}
        </p>
      ))}
      {download && (
        <p style={{ margin: 0 }}>
          <a className={styles.btn} href={download}>
            Tải Excel
          </a>
        </p>
      )}
      {body}
    </section>
  )
}

// Runtime data (cookies via headers, searchParams) must sit under Suspense with cacheComponents.
export default function ReportPage(props: { searchParams: Promise<SearchParams> }) {
  return (
    <Suspense fallback={null}>
      <ReportContent searchParams={props.searchParams} />
    </Suspense>
  )
}
