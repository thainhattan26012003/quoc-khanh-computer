import { sql } from '@payloadcms/db-postgres/drizzle'
import type { Payload } from 'payload'

import { formatVnd } from '@/lib/domain/money'
import { dbOf } from '@/lib/inventory/ledger'
import { loadSaleLines } from '@/lib/inventory/reportData'
import { grossProfit, UNCATEGORISED } from '@/lib/inventory/reports'
import { VOUCHER_TYPES, vnDay, type VoucherType } from '@/lib/inventory/voucherTypes'

import type { ResolvedRange } from './period'
import { loadTodo, type Todo } from './todo'

/** Một chỉ số theo kỳ. `deltaPct` = (value − prev) / |prev|; kỳ trước bằng 0 thì null. */
export type Kpi = { value: number; prev: number; deltaPct: number | null }

export type Overview = {
  range: ResolvedRange
  todo: Todo
  /** Tổng tiền đơn đã chốt trong kỳ, gồm VAT. */
  revenue: Kpi
  /** Lãi gộp như báo cáo lãi gộp: doanh thu chưa VAT − giá vốn. */
  grossProfit: Kpi
  orders: Kpi
  /** Lãi gộp / doanh thu chưa VAT của kỳ. */
  margin: number | null
  /** Giá trị tồn hiện tại (tổng stockValue), không theo kỳ. */
  inventoryValue: number
  skuCount: number
  /** Mỗi ngày trong kỳ, ngày trống = 0; kỳ > 62 ngày gộp theo tháng (day = 'YYYY-MM'). */
  series: { day: string; revenue: number; profit: number }[]
  /** Tối đa 8 mã tồn ≤ ngưỡng sắp hết, theo restockOrder: mã có bán 30 ngày trước, ít ngày đủ bán trước. */
  restock: {
    id: number
    sku: string
    name: string
    stockQty: number
    sold30: number
    daysLeft: number | null
  }[]
  /** Tối đa 8 mã bán nhiều tiền nhất trong kỳ (tiền gồm VAT). */
  topSellers: { id: number; sku: string; name: string; qty: number; revenue: number }[]
  /** 6 danh mục có giá trị tồn lớn nhất + 'Khác'. */
  stockByCategory: { category: string; value: number }[]
  /** 10 việc gần nhất: đơn mới, chốt đơn, lập phiếu, ghi sổ, hủy phiếu. */
  activity: {
    at: string
    kind: 'order' | 'voucher'
    code: string
    text: string
    href: string
    who: string | null
  }[]
  /** Ngày khóa sổ (ngày VN `YYYY-MM-DD`) hoặc null. */
  lockedThrough: string | null
  /** Dòng bán trong kỳ tính giá vốn 0 vì chưa có giá vốn: lãi gộp cao hơn thực tế. */
  grossProfitCostMissing: number
  /** Các bước "Bắt đầu dùng kho"; null khi cả 5 đã xong. */
  onboarding: {
    openingPosted: boolean
    hasSupplier: boolean
    hasPurchase: boolean
    hasStocktake: boolean
    hasLock: boolean
  } | null
}

const DAY_MS = 86400_000
/** Đơn tính doanh thu: như Tổng quan cũ (lib/admin/dashboard.ts). */
const COUNTED = ['confirmed', 'shipping', 'completed']
const DEFAULT_LOW_STOCK = 3
/** Kỳ dài hơn số ngày này thì chuỗi biểu đồ gộp theo tháng. */
const MONTHLY_AFTER_DAYS = 62
const RESTOCK_MAX = 8
const TOP_MAX = 8
const CATEGORY_MAX = 6
const ACTIVITY_MAX = 10
export const OTHER_CATEGORY = 'Khác'

type Row = Record<string, unknown>
const n = (v: unknown) => (v == null ? 0 : Number(v))
const z = (x: number) => x + 0

/** 00:00 giờ VN của ngày `YYYY-MM-DD` và của ngày sau nó (mốc loại trừ cuối kỳ), dạng ISO UTC. */
const startOf = (day: string) => new Date(`${day}T00:00:00.000+07:00`).toISOString()
const endOf = (day: string) => new Date(Date.parse(startOf(day)) + DAY_MS).toISOString()
const addDays = (day: string, k: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + k * DAY_MS).toISOString().slice(0, 10)
const spanDays = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1

function kpi(value: number, prev: number): Kpi {
  return {
    value: z(value),
    prev: z(prev),
    deltaPct: prev === 0 ? null : (value - prev) / Math.abs(prev),
  }
}

/** Các mốc của chuỗi: từng ngày, hoặc từng tháng `YYYY-MM` khi kỳ dài hơn 62 ngày. */
function buckets(range: ResolvedRange): { keys: string[]; monthly: boolean } {
  const monthly = spanDays(range.from, range.to) > MONTHLY_AFTER_DAYS
  const keys: string[] = []
  if (monthly) {
    let [y, m] = range.from.split('-').map(Number)
    const last = range.to.slice(0, 7)
    for (;;) {
      const key = `${y}-${String(m).padStart(2, '0')}`
      keys.push(key)
      if (key >= last) break
      if (++m > 12) {
        m = 1
        y++
      }
    }
  } else {
    for (let d = range.from; d <= range.to; d = addDays(d, 1)) keys.push(d)
  }
  return { keys, monthly }
}

type OrderLine = {
  product?: number | { id: number } | null
  nameSnapshot?: string
  unitPrice?: number
  qty?: number
}

/** Đơn đã chốt có confirmedAt trong kỳ (giờ VN), như getDashboardData. */
async function confirmedOrders(payload: Payload, from: string, to: string) {
  const res = await payload.find({
    collection: 'orders',
    where: {
      and: [
        { status: { in: COUNTED } },
        { confirmedAt: { greater_than_equal: startOf(from) } },
        { confirmedAt: { less_than: endOf(to) } },
      ],
    },
    pagination: false,
    depth: 0,
    overrideAccess: true,
    select: { total: true, confirmedAt: true, lines: true },
  })
  return res.docs as {
    total?: number | null
    confirmedAt?: string | null
    lines?: OrderLine[] | null
  }[]
}

type ProductRow = {
  id: number
  sku: string
  name: string
  stockQty: number
  stockValue: number
  threshold: number
  category: string | null
}

async function loadProducts(
  payload: Payload,
  now: Date,
): Promise<{ products: ProductRow[]; sold30: Map<number, number> }> {
  const db = await dbOf({ payload })
  const since = new Date(now.getTime() - 30 * DAY_MS).toISOString()
  const [p, s] = await Promise.all([
    db.execute(sql`
      SELECT p.id, p.sku, p.name, p.stock_qty, p.stock_value, p.low_stock_threshold, c.name AS category
      FROM products p LEFT JOIN categories c ON c.id = p.category_id`),
    // Bán 30 ngày: bán trừ hoàn đơn hủy và khách trả, bỏ dòng đã hủy (như Tồn kho).
    db.execute(sql`
      SELECT product_id, -SUM(qty_change) AS sold FROM stock_movements
      WHERE cancelled IS NOT TRUE AND reason IN ('sale', 'cancel_restore', 'customer_return')
        AND occurred_at >= ${since}::timestamptz
      GROUP BY product_id`),
  ])
  const products = (p.rows as Row[]).map((r) => ({
    id: n(r.id),
    sku: String(r.sku ?? ''),
    name: String(r.name ?? ''),
    stockQty: n(r.stock_qty),
    stockValue: n(r.stock_value),
    threshold: r.low_stock_threshold == null ? DEFAULT_LOW_STOCK : n(r.low_stock_threshold),
    category: r.category == null ? null : String(r.category),
  }))
  const sold30 = new Map((s.rows as Row[]).map((r) => [n(r.product_id), n(r.sold)]))
  return { products, sold30 }
}

/** Số ngày đủ bán: tồn ÷ (bán 30 ngày ÷ 30), làm tròn xuống. Hết hoặc âm → 0; không bán → null. */
function daysLeftOf(qty: number, sold30: number): number | null {
  if (qty <= 0) return 0
  if (sold30 <= 0) return null
  return Math.floor(qty / (sold30 / 30))
}

type RestockRow = Overview['restock'][number]

/**
 * Thứ tự "Cần nhập hàng": mã có bán trong 30 ngày trước (mã hết mà không ai mua thì chưa cần nhập), rồi ít ngày đủ bán
 * trước (null cuối), rồi bán nhiều trước, rồi SKU.
 */
export function restockOrder(a: RestockRow, b: RestockRow): number {
  const sa = a.sold30 > 0 ? 0 : 1
  const sb = b.sold30 > 0 ? 0 : 1
  if (sa !== sb) return sa - sb
  if (a.daysLeft !== b.daysLeft) {
    if (a.daysLeft == null) return 1
    if (b.daysLeft == null) return -1
    return a.daysLeft - b.daysLeft
  }
  return b.sold30 - a.sold30 || a.sku.localeCompare(b.sku)
}

const SOURCE_TEXT: Record<string, string> = {
  web: 'từ website',
  zalo: 'qua Zalo',
  store: 'tạo tại quầy',
}

/** 10 việc gần nhất, gộp từ năm loại sự kiện (mỗi loại lấy 10 cái mới nhất rồi trộn). */
async function loadActivity(payload: Payload): Promise<Overview['activity']> {
  const db = await dbOf({ payload })
  const { rows } = await db.execute(sql`
    WITH ev AS (
      (SELECT 'voucher' AS kind, 'created' AS ev, v.id, v.code, v.type::text AS type, v.created_at AS at, NULL::integer AS user_id, v.total, NULL::text AS source
       FROM inventory_vouchers v ORDER BY v.created_at DESC LIMIT ${ACTIVITY_MAX})
      UNION ALL
      (SELECT 'voucher', 'posted', v.id, v.code, v.type::text, v.posted_at, v.posted_by_id, v.total, NULL
       FROM inventory_vouchers v WHERE v.posted_at IS NOT NULL ORDER BY v.posted_at DESC LIMIT ${ACTIVITY_MAX})
      UNION ALL
      (SELECT 'voucher', 'cancelled', v.id, v.code, v.type::text, v.cancelled_at, v.cancelled_by_id, v.total, NULL
       FROM inventory_vouchers v WHERE v.cancelled_at IS NOT NULL ORDER BY v.cancelled_at DESC LIMIT ${ACTIVITY_MAX})
      UNION ALL
      -- Đơn lập ở trạng thái đã chốt (tại quầy) chỉ hiện một dòng "Chốt đơn", không kèm "Đơn mới" cùng lúc.
      (SELECT 'order', 'created', o.id, o.code, NULL, o.created_at, NULL, o.total, o.source::text
       FROM orders o WHERE o.confirmed_at IS NULL OR o.confirmed_at > o.created_at + interval '5 seconds'
       ORDER BY o.created_at DESC LIMIT ${ACTIVITY_MAX})
      UNION ALL
      (SELECT 'order', 'confirmed', o.id, o.code, NULL, o.confirmed_at, NULL, o.total, o.source::text
       FROM orders o WHERE o.confirmed_at IS NOT NULL ORDER BY o.confirmed_at DESC LIMIT ${ACTIVITY_MAX})
    ), top AS (SELECT * FROM ev ORDER BY at DESC LIMIT ${ACTIVITY_MAX})
    SELECT top.kind, top.ev, top.id, top.code, top.type, top.total, top.source,
           to_char(top.at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS at,
           COALESCE(NULLIF(u.name, ''), u.email) AS who,
           CASE WHEN top.kind = 'voucher'
             THEN (SELECT count(*) FROM inventory_vouchers_lines l WHERE l._parent_id = top.id)
             ELSE (SELECT COALESCE(SUM(l.qty), 0) FROM orders_lines l WHERE l._parent_id = top.id) END AS items
    FROM top
    LEFT JOIN LATERAL (
      -- Người lập và người chốt đơn: phiếu và đơn không lưu, nhật ký sửa đổi (audit-logs) có. Chốt đơn là dòng nhật ký
      -- tạo đơn hoặc đổi trạng thái ghi trong vòng 5 giây quanh confirmedAt.
      SELECT a.user_id FROM audit_logs a
      WHERE a.collection = (CASE WHEN top.kind = 'voucher' THEN 'inventory-vouchers' ELSE 'orders' END)
        AND a.doc_id = top.id::text
        AND (
          (top.ev = 'created' AND a.operation = 'create')
          OR (top.ev = 'confirmed' AND (a.operation = 'create' OR a.changed_fields ? 'status')
              AND a.created_at BETWEEN top.at - interval '5 seconds' AND top.at + interval '5 seconds')
        )
      ORDER BY a.id DESC LIMIT 1
    ) actor ON TRUE
    LEFT JOIN users u ON u.id = COALESCE(top.user_id, actor.user_id)
    ORDER BY top.at DESC, top.id DESC`)

  return (rows as Row[]).map((r) => {
    const id = n(r.id)
    const code = r.code == null ? '' : String(r.code)
    const items = n(r.items)
    const who = r.who == null ? null : String(r.who)
    const at = String(r.at)
    if (r.kind === 'voucher') {
      const label = VOUCHER_TYPES[String(r.type) as VoucherType]?.label.toLowerCase() ?? 'kho'
      const total = r.total == null ? null : n(r.total)
      const text =
        r.ev === 'posted'
          ? `Ghi sổ ${code}, ${items} dòng${total ? `, ${formatVnd(total)}` : ''}`
          : r.ev === 'cancelled'
            ? `Hủy phiếu ${code}`
            : `Lập phiếu ${label} nháp, ${items} dòng`
      return { at, kind: 'voucher' as const, code, text, href: `/admin/kho/phieu/${id}`, who }
    }
    const text =
      r.ev === 'confirmed'
        ? `Chốt đơn ${code}, ${formatVnd(n(r.total))}`
        : `Đơn mới ${code} ${SOURCE_TEXT[String(r.source)] ?? ''}, ${items} sản phẩm`.replace(
            ' ,',
            ',',
          )
    return { at, kind: 'order' as const, code, text, href: `/admin/collections/orders/${id}`, who }
  })
}

const postedCount = (payload: Payload, type: VoucherType) =>
  payload.count({
    collection: 'inventory-vouchers',
    where: { and: [{ type: { equals: type } }, { status: { equals: 'posted' } }] },
    overrideAccess: true,
  })

/**
 * Số liệu màn hình Tổng quan. Chỉ gọi sau khi đã kiểm người dùng (staffCtx): đọc bằng overrideAccess và SQL.
 * Doanh thu và số đơn: đơn confirmed|shipping|completed theo confirmedAt (như getDashboardData). Lãi gộp: đúng số của
 * báo cáo lãi gộp (grossProfit(loadSaleLines(...)).total.profit).
 */
export async function loadOverview(
  payload: Payload,
  range: ResolvedRange,
  now: Date,
): Promise<Overview> {
  const { keys, monthly } = buckets(range)
  const [
    todo,
    cur,
    prev,
    saleCur,
    salePrev,
    stock,
    activity,
    settings,
    opening,
    suppliers,
    purchase,
    stocktake,
  ] = await Promise.all([
    loadTodo(payload, now),
    confirmedOrders(payload, range.from, range.to),
    confirmedOrders(payload, range.prevFrom, range.prevTo),
    loadSaleLines(payload, { from: range.from, to: range.to }),
    loadSaleLines(payload, { from: range.prevFrom, to: range.prevTo }),
    loadProducts(payload, now),
    loadActivity(payload),
    payload.findGlobal({ slug: 'site-settings', depth: 0, overrideAccess: true }),
    postedCount(payload, 'opening'),
    payload.count({ collection: 'suppliers', overrideAccess: true }),
    postedCount(payload, 'purchase'),
    postedCount(payload, 'stocktake'),
  ])

  const sumTotal = (docs: { total?: number | null }[]) =>
    docs.reduce((a, o) => a + (o.total ?? 0), 0)
  const none = { writeOff: 0, stocktakeDiff: 0 }
  const profitCur = grossProfit(saleCur.lines, none, monthly ? 'month' : 'day')
  const profitPrev = grossProfit(salePrev.lines, none, 'day').total.profit

  // Chuỗi: doanh thu theo ngày chốt đơn, lãi gộp theo hàng của báo cáo.
  const byKey = new Map(keys.map((k) => [k, { day: k, revenue: 0, profit: 0 }]))
  for (const o of cur) {
    if (!o.confirmedAt) continue
    const day = vnDay(o.confirmedAt)
    const b = byKey.get(monthly ? day.slice(0, 7) : day)
    if (b) b.revenue += o.total ?? 0
  }
  for (const r of profitCur.rows) {
    const b = byKey.get(r.key)
    if (b) b.profit = r.profit
  }

  const { products, sold30 } = stock
  const byId = new Map(products.map((p) => [p.id, p]))

  const restock = products
    .filter((p) => p.stockQty <= p.threshold)
    .map((p) => {
      const sold = sold30.get(p.id) ?? 0
      return {
        id: p.id,
        sku: p.sku,
        name: p.name,
        stockQty: p.stockQty,
        sold30: sold,
        daysLeft: daysLeftOf(p.stockQty, sold),
      }
    })
    .sort(restockOrder)
    .slice(0, RESTOCK_MAX)

  const sold = new Map<
    number,
    { id: number; sku: string; name: string; qty: number; revenue: number }
  >()
  for (const o of cur) {
    for (const line of o.lines ?? []) {
      if (line.product == null) continue // sản phẩm đã xóa: dòng không còn id để gộp
      const id = typeof line.product === 'object' ? line.product.id : line.product
      const p = byId.get(id)
      const row = sold.get(id) ?? {
        id,
        sku: p?.sku ?? '',
        name: p?.name ?? line.nameSnapshot ?? '',
        qty: 0,
        revenue: 0,
      }
      row.qty += line.qty ?? 0
      row.revenue += (line.unitPrice ?? 0) * (line.qty ?? 0)
      sold.set(id, row)
    }
  }
  const topSellers = [...sold.values()]
    .sort((a, b) => b.revenue - a.revenue || b.qty - a.qty)
    .slice(0, TOP_MAX)

  const byCategory = new Map<string, number>()
  for (const p of products) {
    const c = p.category ?? UNCATEGORISED
    byCategory.set(c, (byCategory.get(c) ?? 0) + p.stockValue)
  }
  const groups = [...byCategory.entries()]
    .map(([category, value]) => ({ category, value: z(value) }))
    .filter((g) => g.value > 0)
    .sort((a, b) => b.value - a.value)
  const stockByCategory = groups.slice(0, CATEGORY_MAX)
  const rest = groups.slice(CATEGORY_MAX).reduce((a, g) => a + g.value, 0)
  if (rest > 0) stockByCategory.push({ category: OTHER_CATEGORY, value: z(rest) })

  const locked = (settings as { lockedThrough?: string | null }).lockedThrough
  const lockedThrough = locked ? vnDay(locked) : null
  const steps = {
    openingPosted: opening.totalDocs > 0,
    hasSupplier: suppliers.totalDocs > 0,
    hasPurchase: purchase.totalDocs > 0,
    hasStocktake: stocktake.totalDocs > 0,
    hasLock: lockedThrough != null,
  }

  return {
    range,
    todo,
    revenue: kpi(sumTotal(cur), sumTotal(prev)),
    grossProfit: kpi(profitCur.total.profit, profitPrev),
    orders: kpi(cur.length, prev.length),
    margin: profitCur.total.margin,
    inventoryValue: z(products.reduce((a, p) => a + p.stockValue, 0)),
    skuCount: products.length,
    series: [...byKey.values()],
    restock,
    topSellers,
    stockByCategory,
    activity,
    lockedThrough,
    grossProfitCostMissing: saleCur.costMissing.rows,
    onboarding: Object.values(steps).every(Boolean) ? null : steps,
  }
}
