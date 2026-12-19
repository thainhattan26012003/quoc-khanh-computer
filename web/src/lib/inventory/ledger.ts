/**
 * Sổ kho: the one path every stock change takes (orders, vouchers, Excel, a product created with stock).
 * Locks the products, writes ledger rows, re-runs the moving-average chain of each product from its earliest
 * affected row and stores the result on the rows and the product, all in the caller's transaction.
 * Spec: docs/superpowers/specs/2026-12-19-kho-ke-toan-design.md, "Quy tắc tính giá trị" and "Không được xảy ra".
 */
import { sql } from '@payloadcms/db-postgres/drizzle'
import type { PayloadRequest } from 'payload'

import { revalidateProductTags } from '@/hooks/revalidateProduct'

import { InventoryError } from './errors'
import { replayChain, type Balance, type ChainRow, type Costed, type MovementKind, type OrderCost } from './valuation'
import { vnDay } from './voucherTypes'

type Exec = { execute: (q: unknown) => Promise<{ rows: Record<string, unknown>[] }> }
type Row = Record<string, unknown>

/** The drizzle handle of req's open transaction, or the pool when req has none. */
export async function dbOf(req: Pick<PayloadRequest, 'payload' | 'transactionID'>): Promise<Exec> {
  const db = req.payload.db as unknown as { drizzle: Exec; sessions?: Record<string, { db: Exec }> }
  const id = req.transactionID ? String(await req.transactionID) : undefined
  return (id && db.sessions?.[id]?.db) || db.drizzle
}

export type NewMovement = {
  product: number
  kind: MovementKind
  occurredAt: string
  /** Left out for `opening` and `stocktake`: the chain derives it from `targetQty`. */
  qtyChange?: number
  targetQty?: number
  /** Ex-VAT unit cost typed on the voucher; read only for `opening`, `purchase`, `purchase_return`. */
  unitCost?: number
  order?: number
  voucher?: number
  note?: string
  importRef?: string
}

/** Units of these kinds count as sold: a sale adds to soldCount, a restore or a return takes it back. */
const SOLD_KINDS = new Set<MovementKind>(['sale', 'cancel_restore', 'customer_return'])
/** Kinds whose unit cost is an input; every other kind gets its cost from the chain. */
const PRICED_KINDS = new Set<MovementKind>(['opening', 'purchase', 'purchase_return'])
/** Rows per UPDATE … FROM (VALUES …): 9 parameters a row, well under Postgres' 65 535. */
const WRITE_BATCH = 1000

/** A row's place in its product's chain: (occurredAt, id). */
type Key = { at: string; id: number }
const compareKeys = (a: Key, b: Key) => Date.parse(a.at) - Date.parse(b.at) || a.id - b.id

/**
 * A timestamptz column as an exact ISO instant, whatever type parser the driver applies. Selected under another name
 * (`occurred_iso`): an alias named like the column would make ORDER BY sort the text instead of using the chain index.
 */
const isoOf = (column: string) => sql.raw(`to_char(${column} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`)

/** Raw SQL returns numeric as a string: only finite numbers go into the cost chain. */
function num(v: unknown, what: string): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : Number.NaN
  if (!Number.isFinite(n)) throw new Error(`Sổ kho: ${what} không phải số (${String(v)})`)
  return n
}
const numOrNull = (v: unknown, what: string) => (v == null ? null : num(v, what))
/** Negates without producing -0. */
const neg = (x: number) => 0 - x

const lockMessage = (day: string) => `Ngày chứng từ đã khóa sổ (đến ${day.split('-').reverse().join('/')})`

function requireTransaction(req: PayloadRequest) {
  if (!req.transactionID) throw new Error('Sổ kho chỉ ghi trong transaction: dùng req của thao tác đang chạy, hoặc inTransaction')
}

/** Ascending id order, like every other stock writer, so two transactions never wait on each other in a cycle. */
async function lockProducts(req: PayloadRequest, ids: number[]) {
  if (!ids.length) return
  await (await dbOf(req)).execute(sql`SELECT 1 FROM products WHERE id IN ${ids} ORDER BY id FOR NO KEY UPDATE`)
}

/**
 * The lock date as a Vietnam day (`YYYY-MM-DD`), or null. FOR SHARE: saving a new lock date waits for the
 * ledger writes in flight, and a write that starts after the save reads the new date.
 */
export async function readLockedDay(req: PayloadRequest): Promise<string | null> {
  const res = await (await dbOf(req)).execute(
    sql`SELECT ${isoOf('locked_through')} AS locked_through FROM site_settings ORDER BY id LIMIT 1 FOR SHARE`,
  )
  const v = res.rows[0]?.locked_through
  return v == null ? null : vnDay(String(v))
}

function checkOpen(locked: string | null, occurredAt: string) {
  if (locked && vnDay(occurredAt) <= locked) throw new InventoryError(400, lockMessage(locked))
}

/** Refuses an instant whose Vietnam day is on or before the lock date (`lockedThrough` in site settings). */
export async function assertOpen(req: PayloadRequest, occurredAt: string): Promise<void> {
  checkOpen(await readLockedDay(req), occurredAt)
}

function validate(m: NewMovement) {
  if (!Number.isInteger(m.product) || m.product <= 0) throw new Error(`Sổ kho: mã sản phẩm không hợp lệ (${String(m.product)})`)
  if (Number.isNaN(Date.parse(m.occurredAt))) throw new Error(`Sổ kho: thời điểm không hợp lệ (${m.occurredAt})`)
  for (const [field, v] of [['qtyChange', m.qtyChange], ['targetQty', m.targetQty], ['unitCost', m.unitCost]] as const) {
    if (v !== undefined && !Number.isFinite(v)) throw new Error(`Sổ kho: ${field} không phải số (${String(v)})`)
  }
}

const userOf = (req: PayloadRequest) => (req.user?.collection === 'users' ? req.user.id : undefined)

/**
 * Writes `moves` to the ledger in req's transaction and re-costs every product they touch.
 * Steps: lock the products (ascending id, FOR NO KEY UPDATE); refuse when the earliest row falls on a locked day;
 * create the rows; re-run each product's chain from its earliest new row; move soldCount for sales, restores
 * and customer returns; clear the product pages once committed (unless `context.skipRevalidate`).
 */
export async function recordMovements(req: PayloadRequest, moves: NewMovement[]): Promise<void> {
  if (!moves.length) return
  requireTransaction(req)
  moves.forEach(validate)

  const productIds = [...new Set(moves.map((m) => m.product))].sort((a, b) => a - b)
  await lockProducts(req, productIds)
  // Read after the product locks: a lock-date save never sits between two writers waiting on each other.
  const locked = await readLockedDay(req)
  const earliest = moves.reduce((a, m) => (Date.parse(m.occurredAt) < Date.parse(a) ? m.occurredAt : a), moves[0].occurredAt)
  checkOpen(locked, earliest)

  const user = userOf(req)
  const from = new Map<number, Key>()
  const sold = new Map<number, number>()
  for (const m of moves) {
    const doc = await req.payload.create({
      collection: 'stock-movements',
      data: {
        product: m.product,
        reason: m.kind,
        occurredAt: m.occurredAt,
        qtyChange: m.qtyChange ?? 0,
        targetQty: m.targetQty,
        unitCost: m.unitCost,
        order: m.order,
        voucher: m.voucher,
        note: m.note,
        importRef: m.importRef,
        user,
      },
      req,
      overrideAccess: true,
      depth: 0,
    })
    const key = { at: doc.occurredAt, id: doc.id }
    const first = from.get(m.product)
    if (!first || compareKeys(key, first) < 0) from.set(m.product, key)
    if (SOLD_KINDS.has(m.kind)) sold.set(m.product, (sold.get(m.product) ?? 0) + (m.qtyChange ?? 0))
  }

  const slugs: (string | null)[] = []
  for (const id of productIds) slugs.push(await revalue(req, id, from.get(id) as Key, locked, sold.get(id) ?? 0))
  if (!req.context?.skipRevalidate) revalidateProductTags(slugs)
}

/**
 * Cancels a posted voucher's ledger rows (spec "Hủy phiếu", Luật Kế toán Điều 27.4): each row is marked
 * `cancelled` and gets a reversal row (same product, kind, voucher, order and instant; quantity and money
 * negated as they stand now; `reverses` pointing back; also `cancelled`). The chain is then re-run from the
 * earliest original row, so the voucher costs as if it never existed. Nothing is deleted.
 */
export async function reverseVoucherMovements(req: PayloadRequest, voucherId: number): Promise<void> {
  requireTransaction(req)
  const db = await dbOf(req)
  const ofVoucher = sql`voucher_id = ${voucherId} AND cancelled IS NOT TRUE`

  const touched = await db.execute(sql`SELECT DISTINCT product_id FROM stock_movements WHERE ${ofVoucher}`)
  await lockProducts(req, touched.rows.map((r) => num(r.product_id, 'product_id')).sort((a, b) => a - b))
  // Read the rows under the locks: a sale committed in between may have re-costed them.
  const { rows } = await db.execute(sql`
    SELECT id, product_id, reason, order_id, ${isoOf('occurred_at')} AS occurred_iso, qty_change, value_change, cogs_adjust
    FROM stock_movements WHERE ${ofVoucher}
    ORDER BY occurred_at, id`)
  if (!rows.length) throw new InventoryError(409, 'Phiếu không còn dòng sổ kho nào để hủy')
  const locked = await readLockedDay(req)
  checkOpen(locked, String(rows[0].occurred_iso))

  await db.execute(sql`UPDATE stock_movements SET cancelled = true, updated_at = now() WHERE id IN ${rows.map((r) => num(r.id, 'id'))}`)

  const user = userOf(req)
  const from = new Map<number, Key>()
  const sold = new Map<number, number>()
  for (const r of rows) {
    const id = num(r.id, 'id')
    const product = num(r.product_id, `product dòng ${id}`)
    const kind = String(r.reason) as MovementKind
    const occurredAt = String(r.occurred_iso)
    const qtyChange = neg(num(r.qty_change, `qtyChange dòng ${id}`))
    await req.payload.create({
      collection: 'stock-movements',
      data: {
        product,
        reason: kind,
        voucher: voucherId,
        order: r.order_id == null ? undefined : num(r.order_id, `order dòng ${id}`),
        occurredAt,
        qtyChange,
        valueChange: neg(num(r.value_change, `valueChange dòng ${id}`)),
        cogsAdjust: neg(num(r.cogs_adjust, `cogsAdjust dòng ${id}`)),
        reverses: id,
        cancelled: true,
        user,
      },
      req,
      overrideAccess: true,
      depth: 0,
    })
    // Rows come in chain order, so a product's first row is its earliest.
    if (!from.has(product)) from.set(product, { at: occurredAt, id })
    if (SOLD_KINDS.has(kind)) sold.set(product, (sold.get(product) ?? 0) + qtyChange)
  }

  const slugs: (string | null)[] = []
  for (const [product, key] of [...from].sort(([a], [b]) => a - b)) slugs.push(await revalue(req, product, key, locked, sold.get(product) ?? 0))
  if (!req.context?.skipRevalidate) revalidateProductTags(slugs)
}

function chainRowOf(r: Row): ChainRow {
  const id = num(r.id, 'id')
  const kind = String(r.reason) as MovementKind
  return {
    id,
    kind,
    occurredAt: String(r.occurred_iso),
    qtyChange: num(r.qty_change, `qtyChange dòng ${id}`),
    targetQty: numOrNull(r.target_qty, `targetQty dòng ${id}`),
    // Only a typed price is input. The chain computes every other unit cost, so a stored one must not feed back in.
    unitCost: PRICED_KINDS.has(kind) ? numOrNull(r.unit_cost, `unitCost dòng ${id}`) : null,
    orderId: r.order_id == null ? null : num(r.order_id, `order dòng ${id}`),
  }
}

const COSTED_COLUMNS = [
  ['qtyChange', 'qty_change'],
  ['unitCost', 'unit_cost'],
  ['valueChange', 'value_change'],
  ['cogsAdjust', 'cogs_adjust'],
  ['qtyAfter', 'qty_after'],
  ['valueAfter', 'value_after'],
  ['avgAfter', 'avg_after'],
] as const satisfies readonly (readonly [keyof Costed, string])[]

/** Numbers are stored at full precision, so a stored value reads back as the identical double. */
const differs = (c: Costed, stored: Row) =>
  stored.cost_missing !== c.costMissing || COSTED_COLUMNS.some(([field, column]) => stored[column] == null || Number(stored[column]) !== c[field])

async function writeCosted(db: Exec, rows: Costed[]) {
  const values = sql.join(
    rows.map(
      (c) =>
        sql`(${c.id}::integer, ${c.qtyChange}::numeric, ${c.unitCost}::numeric, ${c.valueChange}::numeric, ${c.cogsAdjust}::numeric, ${c.qtyAfter}::numeric, ${c.valueAfter}::numeric, ${c.avgAfter}::numeric, ${c.costMissing}::boolean)`,
    ),
    sql`, `,
  )
  await db.execute(sql`
    UPDATE stock_movements AS m
    SET qty_change = v.qty_change, unit_cost = v.unit_cost, value_change = v.value_change, cogs_adjust = v.cogs_adjust,
        qty_after = v.qty_after, value_after = v.value_after, avg_after = v.avg_after, cost_missing = v.cost_missing,
        updated_at = now()
    FROM (VALUES ${values}) AS v(id, qty_change, unit_cost, value_change, cogs_adjust, qty_after, value_after, avg_after, cost_missing)
    WHERE m.id = v.id`)
}

/**
 * Re-runs one product's chain from `from` (inclusive) over its live rows (`cancelled` false), rewrites the rows
 * whose numbers moved and sets the product's stock, value and average to the chain's end. The caller holds the
 * product lock. Start balance: the last live row before `from`; orderCost: what the orders seen in the segment
 * sold and took back before `from`.
 */
async function revalue(req: PayloadRequest, productId: number, from: Key, locked: string | null, soldDelta: number): Promise<string | null> {
  const db = await dbOf(req)
  const live = sql`product_id = ${productId} AND cancelled IS NOT TRUE`
  const startKey = sql`(${from.at}::timestamptz, ${from.id}::integer)`

  const prev = (
    await db.execute(sql`
      SELECT id, qty_after, value_after, avg_after FROM stock_movements
      WHERE ${live} AND (occurred_at, id) < ${startKey}
      ORDER BY occurred_at DESC, id DESC LIMIT 1`)
  ).rows[0]
  const start: Balance = prev
    ? {
        qty: num(prev.qty_after, `qtyAfter dòng ${String(prev.id)}`),
        value: num(prev.value_after, `valueAfter dòng ${String(prev.id)}`),
        avg: num(prev.avg_after, `avgAfter dòng ${String(prev.id)}`),
      }
    : { qty: 0, value: 0, avg: 0 }

  const { rows: stored } = await db.execute(sql`
    SELECT id, reason, ${isoOf('occurred_at')} AS occurred_iso, order_id, qty_change, target_qty, unit_cost,
           value_change, cogs_adjust, qty_after, value_after, avg_after, cost_missing
    FROM stock_movements
    WHERE ${live} AND (occurred_at, id) >= ${startKey}
    ORDER BY occurred_at, id`)
  const chain = stored.map(chainRowOf)

  const orderIds = [...new Set(chain.map((r) => r.orderId).filter((id): id is number => id !== null))]
  const orderCost: OrderCost = new Map()
  if (orderIds.length) {
    const before = await db.execute(sql`
      SELECT order_id, -SUM(qty_change) AS qty, -SUM(value_change) AS value FROM stock_movements
      WHERE ${live} AND order_id IN ${orderIds} AND reason IN ('sale', 'cancel_restore', 'customer_return')
        AND (occurred_at, id) < ${startKey}
      GROUP BY order_id`)
    for (const r of before.rows) {
      orderCost.set(num(r.order_id, 'order_id'), { qty: num(r.qty, `số đã bán của đơn ${String(r.order_id)}`), value: num(r.value, `giá vốn của đơn ${String(r.order_id)}`) })
    }
  }

  const { rows: costed, end } = replayChain(start, orderCost, chain)
  const storedById = new Map(stored.map((r) => [num(r.id, 'id'), r]))
  const changed = costed.filter((c) => differs(c, storedById.get(c.id) as Row))
  if (locked && changed.some((c) => vnDay(String(storedById.get(c.id)?.occurred_iso)) <= locked)) {
    throw new InventoryError(400, lockMessage(locked))
  }
  for (let i = 0; i < changed.length; i += WRITE_BATCH) await writeCosted(db, changed.slice(i, i + WRITE_BATCH))

  const res = await db.execute(sql`
    UPDATE products
    SET stock_qty = ${end.qty}, stock_value = ${end.value}, avg_cost = ${end.avg},
        sold_count = GREATEST(0, sold_count - ${soldDelta}), updated_at = now()
    WHERE id = ${productId}
    RETURNING slug`)
  if (!res.rows.length) throw new Error(`Không tìm thấy sản phẩm #${productId}`)
  return (res.rows[0].slug as string | null) ?? null
}
