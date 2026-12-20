import { sql, type SQL } from '@payloadcms/db-postgres/drizzle'
import type { Payload } from 'payload'

import { dbOf } from '@/lib/inventory/ledger'

/** "Tồn lâu": có tồn mà 90 ngày không xuất và không nhập (chủ chốt 90 ngày). */
export const SLOW_DAYS = 90
/** Ngưỡng sắp hết khi mã chưa đặt riêng: như loadTodo (huy hiệu menu) và giá trị mặc định của trường. */
export const DEFAULT_LOW_STOCK = 3
export const STOCK_PAGE_SIZE = 50
const SOLD_DAYS = 30
const DAY_MS = 86400_000

export type StockFilter = 'all' | 'low' | 'out' | 'negative' | 'slow' | 'no-cost'
export type StockSort = 'sku' | 'name' | 'stockQty' | 'stockValue' | 'daysLeft' | 'lastOutAt'
export type StockRow = {
  id: number
  sku: string
  name: string
  category: string | null
  stockQty: number
  avgCost: number
  stockValue: number
  price: number | null
  threshold: number
  sold30: number
  daysLeft: number | null
  lastInAt: string | null
  lastOutAt: string | null
  status: 'ok' | 'low' | 'out' | 'negative'
  slow: boolean
  costMissing: boolean
}
export type StockQuery = { filter: StockFilter; q?: string; categoryId?: number; sort: StockSort; dir: 'asc' | 'desc'; page: number; pageSize: number }
export type StockPage = { rows: StockRow[]; total: number; counts: Record<StockFilter, number>; totals: { skus: number; qty: number; value: number } }

export const STOCK_FILTERS: readonly StockFilter[] = ['all', 'low', 'out', 'negative', 'slow', 'no-cost']
export const STOCK_SORTS: readonly StockSort[] = ['sku', 'name', 'stockQty', 'stockValue', 'daysLeft', 'lastOutAt']

/** Tình trạng tồn: âm, hết (0), sắp hết (0 < tồn ≤ ngưỡng), còn hàng. Cùng điều kiện với loadTodo. */
export function stockStatus(qty: number, threshold: number): StockRow['status'] {
  if (qty < 0) return 'negative'
  if (qty === 0) return 'out'
  return qty <= threshold ? 'low' : 'ok'
}

/** Số ngày đủ bán = tồn ÷ (bán 30 ngày ÷ 30), làm tròn xuống. Hết hoặc âm: 0. Không bán trong 30 ngày: null. */
export function daysLeft(qty: number, sold30: number): number | null {
  if (qty <= 0) return 0
  if (sold30 <= 0) return null
  // tồn × 30 ÷ bán: chia số nguyên một lần, giống công thức SQL dùng để sắp xếp.
  return Math.floor((qty * SOLD_DAYS) / sold30)
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/** Tham số URL của màn Tồn kho và của file xuất. Giá trị lạ rơi về mặc định, không bao giờ lỗi. */
export function parseStockQuery(sp: Record<string, string | string[] | undefined>): StockQuery {
  const str = (k: string) => {
    const v = first(sp[k])
    return typeof v === 'string' ? v : undefined
  }
  const filter = str('filter')
  const sort = str('sort')
  const page = str('page')
  const category = str('category')
  const q = str('q')?.trim().slice(0, 60)
  const out: StockQuery = {
    filter: (STOCK_FILTERS as readonly string[]).includes(filter ?? '') ? (filter as StockFilter) : 'all',
    sort: (STOCK_SORTS as readonly string[]).includes(sort ?? '') ? (sort as StockSort) : 'sku',
    dir: str('dir') === 'desc' ? 'desc' : 'asc',
    page: page && /^\d{1,6}$/.test(page) && Number(page) >= 1 ? Number(page) : 1,
    pageSize: STOCK_PAGE_SIZE,
  }
  if (q) out.q = q
  if (category && /^\d{1,9}$/.test(category)) out.categoryId = Number(category)
  return out
}

type Row = Record<string, unknown>
const num = (v: unknown) => (v == null ? 0 : Number(v))
const isoOf = (column: string) => sql.raw(`to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`)
/** Mẫu ILIKE "chứa": %, _ và \ người dùng gõ được hiểu là chữ thường. */
const containsPattern = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`

/** Điều kiện của từng tab, viết trên các cột của CTE `flagged`. */
const FILTER_SQL: Record<StockFilter, SQL> = {
  all: sql`TRUE`,
  low: sql`status = 'low'`,
  out: sql`status = 'out'`,
  negative: sql`status = 'negative'`,
  slow: sql`slow`,
  'no-cost': sql`cost_missing`,
}

const SORT_SQL: Record<StockSort, string> = {
  sku: 'sku',
  name: 'name',
  stockQty: 'stock_qty',
  stockValue: 'stock_value',
  daysLeft: 'days_left',
  lastOutAt: 'last_out',
}

/**
 * Mỗi sản phẩm một dòng kèm cờ tình trạng, trong phạm vi tìm/danh mục. Điều kiện sắp hết, hết, âm, chưa có giá vốn
 * giống hệt loadTodo (src/lib/staff/todo.ts) để số trên tab khớp huy hiệu menu khi không tìm.
 */
function flaggedCte(q: StockQuery, now: Date): SQL {
  const since30 = new Date(now.getTime() - SOLD_DAYS * DAY_MS).toISOString()
  const since90 = new Date(now.getTime() - SLOW_DAYS * DAY_MS).toISOString()
  const scope: SQL[] = []
  if (q.q) {
    const pat = containsPattern(q.q)
    scope.push(sql`(p.sku ILIKE ${pat} OR p.name ILIKE ${pat})`)
  }
  if (q.categoryId !== undefined) scope.push(sql`p.category_id = ${q.categoryId}`)
  const where = scope.length ? sql.join(scope, sql` AND `) : sql`TRUE`
  // Nhập = dòng sổ làm tồn tăng, xuất = dòng làm tồn giảm (gồm bán, xuất hủy, trả nhà cung cấp, kiểm kê thiếu).
  // Bán 30 ngày = −Σ đổi của sale, cancel_restore, customer_return: số bán trừ số hoàn; hoàn nhiều hơn bán thì 0.
  return sql`
    WITH mv AS (
      SELECT m.product_id,
             max(m.occurred_at) FILTER (WHERE m.qty_change > 0) AS last_in,
             max(m.occurred_at) FILTER (WHERE m.qty_change < 0) AS last_out,
             COALESCE(-sum(m.qty_change) FILTER (
               WHERE m.reason IN ('sale', 'cancel_restore', 'customer_return') AND m.occurred_at >= ${since30}::timestamptz
             ), 0) AS sold30
      FROM stock_movements m
      WHERE m.cancelled IS NOT TRUE
      GROUP BY m.product_id
    ),
    base AS (
      SELECT p.id, p.sku, p.name, c.name AS category, p.price,
             COALESCE(p.stock_qty, 0) AS stock_qty,
             COALESCE(p.avg_cost, 0) AS avg_cost,
             COALESCE(p.stock_value, 0) AS stock_value,
             COALESCE(p.low_stock_threshold, ${DEFAULT_LOW_STOCK}) AS threshold,
             GREATEST(COALESCE(mv.sold30, 0), 0) AS sold30,
             mv.last_in, mv.last_out
      FROM products p
      LEFT JOIN categories c ON c.id = p.category_id
      LEFT JOIN mv ON mv.product_id = p.id
      WHERE ${where}
    ),
    flagged AS (
      SELECT base.*,
             CASE WHEN stock_qty < 0 THEN 'negative' WHEN stock_qty = 0 THEN 'out'
                  WHEN stock_qty <= threshold THEN 'low' ELSE 'ok' END AS status,
             (stock_qty > 0 AND (last_out IS NULL OR last_out < ${since90}::timestamptz)
                            AND (last_in IS NULL OR last_in < ${since90}::timestamptz)) AS slow,
             (stock_qty > 0 AND avg_cost = 0) AS cost_missing,
             CASE WHEN stock_qty <= 0 THEN 0 WHEN sold30 <= 0 THEN NULL
                  ELSE floor(stock_qty * ${SOLD_DAYS} / sold30) END AS days_left
      FROM base
    )`
}

function toRow(r: Row): StockRow {
  const stockQty = num(r.stock_qty)
  const threshold = num(r.threshold)
  const sold30 = num(r.sold30)
  const avgCost = num(r.avg_cost)
  return {
    id: num(r.id),
    sku: String(r.sku),
    name: String(r.name),
    category: r.category == null ? null : String(r.category),
    stockQty,
    avgCost,
    stockValue: num(r.stock_value),
    price: r.price == null ? null : Number(r.price),
    threshold,
    sold30,
    daysLeft: daysLeft(stockQty, sold30),
    lastInAt: r.last_in == null ? null : String(r.last_in),
    lastOutAt: r.last_out == null ? null : String(r.last_out),
    status: stockStatus(stockQty, threshold),
    slow: r.slow === true,
    costMissing: stockQty > 0 && avgCost === 0,
  }
}

async function selectRows(payload: Payload, q: StockQuery, now: Date, page?: { limit: number; offset: number }): Promise<StockRow[]> {
  const db = await dbOf({ payload } as Parameters<typeof dbOf>[0])
  const col = sql.raw(SORT_SQL[q.sort])
  const dir = sql.raw(q.dir === 'desc' ? 'DESC' : 'ASC')
  const { rows } = await db.execute(sql`
    ${flaggedCte(q, now)}
    SELECT id, sku, name, category, price, stock_qty, avg_cost, stock_value, threshold, sold30, slow,
           ${isoOf('last_in')} AS last_in, ${isoOf('last_out')} AS last_out
    FROM flagged
    WHERE ${FILTER_SQL[q.filter]}
    ORDER BY ${col} ${dir} NULLS LAST, sku ASC, id ASC
    ${page ? sql`LIMIT ${page.limit} OFFSET ${page.offset}` : sql``}`)
  return (rows as Row[]).map(toRow)
}

/** Mọi dòng khớp lọc, không phân trang (file Excel). Chỉ gọi sau khi đã kiểm người dùng đăng nhập. */
export function loadStockRows(payload: Payload, q: StockQuery, now: Date): Promise<StockRow[]> {
  return selectRows(payload, q, now)
}

/**
 * Một trang của màn Tồn kho. `counts` theo phạm vi tìm/danh mục (bỏ qua tab đang chọn); `totals` (dòng tóm tắt
 * dưới tiêu đề) cũng vậy, nên đổi tab không đổi số tổng. Trang ngoài khoảng trả trang cuối.
 * Chỉ gọi sau khi đã kiểm người dùng đăng nhập: đọc giá vốn bằng SQL.
 */
export async function loadStockList(payload: Payload, q: StockQuery, now: Date): Promise<StockPage> {
  const db = await dbOf({ payload } as Parameters<typeof dbOf>[0])
  const { rows: agg } = await db.execute(sql`
    ${flaggedCte(q, now)}
    SELECT count(*) AS all_count,
           count(*) FILTER (WHERE status = 'low') AS low,
           count(*) FILTER (WHERE status = 'out') AS out,
           count(*) FILTER (WHERE status = 'negative') AS negative,
           count(*) FILTER (WHERE slow) AS slow,
           count(*) FILTER (WHERE cost_missing) AS no_cost,
           COALESCE(sum(stock_qty), 0) AS qty,
           COALESCE(sum(stock_value), 0) AS value
    FROM flagged`)
  const a = (agg[0] ?? {}) as Row
  const counts: Record<StockFilter, number> = {
    all: num(a.all_count),
    low: num(a.low),
    out: num(a.out),
    negative: num(a.negative),
    slow: num(a.slow),
    'no-cost': num(a.no_cost),
  }
  const total = counts[q.filter]
  const pageSize = Math.max(1, Math.floor(q.pageSize))
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const page = Math.min(Math.max(1, Math.floor(q.page)), pages)
  const rows = total === 0 ? [] : await selectRows(payload, q, now, { limit: pageSize, offset: (page - 1) * pageSize })
  return { rows, total, counts, totals: { skus: counts.all, qty: num(a.qty), value: num(a.value) } }
}
