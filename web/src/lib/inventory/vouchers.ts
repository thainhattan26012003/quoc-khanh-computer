/**
 * Phiếu kho: post, cancel and copy. Every stock change of a voucher goes through the ledger service in one
 * transaction with the voucher's own status change, so a voucher is posted (or cancelled) exactly when its
 * ledger rows are. Spec: docs/superpowers/specs/2026-12-19-kho-ke-toan-design.md, "Loại phiếu",
 * "Quy tắc tính giá trị" (timestamps, "Hủy phiếu") and "Không được xảy ra".
 *
 * Lock order, the same everywhere so two writers never wait on each other in a cycle:
 * voucher row (FOR UPDATE) → order row of a customer return (FOR UPDATE, as an order edit takes it) →
 * products (ascending, in recordMovements / reverseVoucherMovements) → the code counter (advisory, posting only).
 */
import { sql } from '@payloadcms/db-postgres/drizzle'
import { APIError, type PayloadRequest } from 'payload'

import type { InventoryVoucher } from '@/payload-types'

import { InventoryError } from './errors'
import { dbOf, readLockedDay, recordMovements, reverseVoucherMovements, type NewMovement } from './ledger'
import { inTransaction } from './tx'
import { occurredAtFor, PRICED_TYPES, voucherCode, voucherProblems, VOUCHER_TYPES, vnDay, type VoucherType } from './voucherTypes'

type Ref = number | { id: number } | null | undefined
const idOf = (ref: Ref): number | null => (ref == null ? null : typeof ref === 'object' ? ref.id : ref)
const num = (v: unknown) => Number(v)

/** Writes by this service pass the voucher guard (status changes, edits of a posted voucher). */
const SERVICE = { voucherService: true } as const

const userOf = (req: PayloadRequest) => (req.user?.collection === 'users' ? req.user.id : undefined)

/** Locks the voucher row and returns what it holds now, after any post or cancel that committed while we waited. */
async function lockVoucher(req: PayloadRequest, id: number) {
  const { rows } = await (await dbOf(req)).execute(sql`SELECT status, type, order_id FROM inventory_vouchers WHERE id = ${id} FOR UPDATE`)
  if (!rows.length) throw new APIError('Không tìm thấy phiếu', 404, undefined, true)
  return { status: String(rows[0].status), type: String(rows[0].type) as VoucherType, order: rows[0].order_id == null ? null : num(rows[0].order_id) }
}

async function lockOrder(req: PayloadRequest, id: number) {
  const { rows } = await (await dbOf(req)).execute(sql`SELECT status FROM orders WHERE id = ${id} FOR UPDATE`)
  return rows.length ? String(rows[0].status) : null
}

type Line = { id?: string | null; product: number; qty: number; unitCost: number | null; vatRate?: number | null; note?: string | null }

const linesOf = (v: InventoryVoucher): Line[] =>
  (v.lines ?? []).map((l) => ({
    id: l.id,
    product: idOf(l.product as Ref) as number,
    qty: l.qty,
    unitCost: l.unitCost ?? null,
    vatRate: l.vatRate,
    note: l.note,
  }))

/**
 * A purchase return line with no price takes the price of the same product on its source purchase (spec "Loại phiếu"
 * footnote ¹: the value written off matches what the supplier credits). Ex-VAT, like every NM/TL unit cost.
 * Returns true when a line was filled, so the voucher saves the price it was posted at.
 */
async function fillReturnCosts(req: PayloadRequest, v: InventoryVoucher, lines: Line[]): Promise<boolean> {
  const sourceId = idOf(v.sourceVoucher as Ref)
  if (sourceId === null || lines.every((l) => l.unitCost !== null)) return false
  const source = await req.payload.findByID({ collection: 'inventory-vouchers', id: sourceId, depth: 0, req, overrideAccess: true })
  if (source.type !== 'purchase' || source.status !== 'posted') {
    throw new InventoryError(400, 'Phiếu nhập gốc phải là phiếu nhập mua đã ghi sổ')
  }
  const costOf = new Map(linesOf(source).map((l) => [l.product, l.unitCost]))
  lines.forEach((l, i) => {
    if (l.unitCost !== null) return
    const cost = costOf.get(l.product)
    if (cost == null) throw new InventoryError(400, `Dòng ${i + 1}: sản phẩm không có trên phiếu nhập gốc ${source.code ?? ''}`.trim())
    l.unitCost = cost
  })
  return true
}

/**
 * A customer may return up to what the order still has sold of each product: −Σ qtyChange of its live sale,
 * restore and return rows. Read under the order lock, which every writer of those rows holds.
 */
async function checkReturnable(req: PayloadRequest, orderId: number, lines: Line[]) {
  const { rows } = await (await dbOf(req)).execute(sql`
    SELECT product_id, -SUM(qty_change) AS qty FROM stock_movements
    WHERE order_id = ${orderId} AND cancelled IS NOT TRUE AND reason IN ('sale', 'cancel_restore', 'customer_return')
    GROUP BY product_id`)
  const sold = new Map(rows.map((r) => [num(r.product_id), num(r.qty)]))
  for (const l of lines) {
    const n = sold.get(l.product) ?? 0
    if (l.qty > n) throw new InventoryError(400, `Số lượng trả vượt số đã bán (${n})`)
  }
}

/** The instant of the order's latest live sale row, as an exact ISO string, or null. */
async function lastSaleAt(req: PayloadRequest, orderId: number): Promise<string | null> {
  const { rows } = await (await dbOf(req)).execute(sql`
    SELECT to_char(MAX(occurred_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS at FROM stock_movements
    WHERE order_id = ${orderId} AND cancelled IS NOT TRUE AND reason = 'sale'`)
  return rows[0]?.at == null ? null : String(rows[0].at)
}

/** Throws (so the whole post rolls back) when a live row of the voucher left its product below zero; names what was there just before. */
async function assertCovered(req: PayloadRequest, voucherId: number): Promise<void> {
  const { rows } = await (await dbOf(req)).execute(sql`
    SELECT p.sku, m.qty_after - m.qty_change AS before FROM stock_movements m JOIN products p ON p.id = m.product_id
    WHERE m.voucher_id = ${voucherId} AND m.cancelled IS NOT TRUE AND m.qty_after < 0
    ORDER BY m.occurred_at, m.id LIMIT 1`)
  if (rows.length) throw new InventoryError(400, `Không đủ tồn để xuất: ${String(rows[0].sku)} còn ${num(rows[0].before)}`)
}

const dmy = (day: string) => day.split('-').reverse().join('/')

/** The next code of the type for the month of `day`. The advisory lock holds the counter until commit. */
async function nextCode(req: PayloadRequest, type: VoucherType, day: string): Promise<string> {
  const db = await dbOf(req)
  const prefix = VOUCHER_TYPES[type].prefix
  const yymm = day.slice(2, 4) + day.slice(5, 7)
  await db.execute(sql`SELECT pg_advisory_xact_lock(hashtext('voucher:' || ${prefix} || ${yymm}))`)
  const pattern = `^${prefix}-${yymm}-([0-9]+)$`
  const { rows } = await db.execute(sql`SELECT COALESCE(MAX(substring(code FROM ${pattern})::integer), 0) AS n FROM inventory_vouchers WHERE code ~ ${pattern}`)
  return voucherCode(type, day, num(rows[0].n) + 1)
}

/**
 * Posts a draft: validates it, writes one ledger row per line at the voucher's instant, numbers it and marks it
 * posted, all in one transaction. A second post, also one racing this one, gets 409.
 */
export async function postVoucher(req: PayloadRequest, id: number): Promise<{ code: string }> {
  return inTransaction(req, async (tx) => {
    // The decision is made on the locked read: a post that waited on this lock sees the committed 'posted'.
    const head = await lockVoucher(tx, id)
    if (head.status !== 'draft') throw new InventoryError(409, head.status === 'cancelled' ? 'Phiếu đã hủy' : 'Phiếu đã ghi sổ')
    const v = await tx.payload.findByID({ collection: 'inventory-vouchers', id, depth: 0, req: tx, overrideAccess: true })
    const type = v.type as VoucherType
    const lines = linesOf(v)
    const orderId = idOf(v.order as Ref)

    const filled = type === 'purchase_return' ? await fillReturnCosts(tx, v, lines) : false
    const problems = voucherProblems({ type, supplier: idOf(v.supplier as Ref), order: orderId, reason: v.reason, lines })
    if (problems.length) throw new InventoryError(400, problems.join('; '))
    const day = vnDay(v.docDate)
    let occurredAt = occurredAtFor(type, day, new Date())

    if (type === 'customer_return') {
      const status = await lockOrder(tx, orderId as number)
      if (status === null) throw new InventoryError(400, 'Không tìm thấy đơn hàng gốc')
      // A completed order can no longer be cancelled, so a return never meets a cancel restoring the same units.
      if (status !== 'completed') throw new InventoryError(400, 'Chỉ nhận hàng trả cho đơn đã hoàn thành')
      await checkReturnable(tx, orderId as number, lines)
      // A return is costed at what the order sold at only when it comes after the sale in the chain. Backdated to the
      // sale's own day, the start of that day would put it before the sale: it goes on the sale's instant instead
      // (a later id, so after it). Dated before the sale's day, it cannot be right.
      const sold = await lastSaleAt(tx, orderId as number)
      if (sold && vnDay(sold) > day) throw new InventoryError(400, `Ngày trả hàng không được trước ngày bán (${dmy(vnDay(sold))})`)
      if (sold && Date.parse(occurredAt) < Date.parse(sold)) occurredAt = sold
    }

    const { kind, direction } = VOUCHER_TYPES[type]
    const priced = PRICED_TYPES.includes(type)
    const moves: NewMovement[] = lines.map((l) => ({
      product: l.product,
      kind,
      occurredAt,
      voucher: id,
      ...(direction === 'set' ? { targetQty: l.qty } : { qtyChange: direction === 'out' ? 0 - l.qty : l.qty }),
      unitCost: priced ? (l.unitCost as number) : undefined,
      order: type === 'customer_return' ? (orderId as number) : undefined,
      note: l.note ?? undefined,
    }))
    await recordMovements(tx, moves)
    // Stock leaving as a write-off or supplier return must exist at the voucher's own position (sales may still go negative: preorders).
    if (type === 'write_off' || type === 'purchase_return') await assertCovered(tx, id)

    const code = await nextCode(tx, type, day)
    await tx.payload.update({
      collection: 'inventory-vouchers',
      id,
      data: { status: 'posted', code, postedAt: new Date().toISOString(), postedBy: userOf(tx), ...(filled ? { lines } : {}) },
      req: tx,
      overrideAccess: true,
      context: SERVICE,
      depth: 0,
    })
    return { code }
  })
}

/**
 * Cancels a posted voucher (spec "Hủy phiếu"): its ledger rows are kept, marked cancelled and reversed, the chain
 * re-runs as if it never existed, and the voucher keeps its code with status cancelled and the reason.
 */
export async function cancelVoucher(req: PayloadRequest, id: number, reason: string): Promise<void> {
  const why = typeof reason === 'string' ? reason.trim() : ''
  if (!why) throw new InventoryError(400, 'Cần lý do hủy phiếu')
  await inTransaction(req, async (tx) => {
    const head = await lockVoucher(tx, id)
    if (head.status !== 'posted') throw new InventoryError(409, head.status === 'cancelled' ? 'Phiếu đã hủy' : 'Phiếu nháp chưa ghi sổ, không cần hủy')
    if (head.type === 'customer_return' && head.order !== null) await lockOrder(tx, head.order)
    await reverseVoucherMovements(tx, id)
    await tx.payload.update({
      collection: 'inventory-vouchers',
      id,
      data: { status: 'cancelled', cancelReason: why, cancelledAt: new Date().toISOString(), cancelledBy: userOf(tx) },
      req: tx,
      overrideAccess: true,
      context: SERVICE,
      depth: 0,
    })
  })
}

/**
 * A new draft of the same type, counterpart, invoice and lines: how a cancelled voucher is redone. It keeps the
 * original document date, so a corrected voucher lands where the first one did; dated on a locked day, it takes today.
 */
export async function copyVoucher(req: PayloadRequest, id: number): Promise<{ id: number }> {
  return inTransaction(req, async (tx) => {
    const v = await tx.payload.findByID({ collection: 'inventory-vouchers', id, depth: 0, req: tx, overrideAccess: true })
    const locked = await readLockedDay(tx)
    const original = vnDay(v.docDate)
    const day = locked && original <= locked ? vnDay(new Date()) : original
    const copy = await tx.payload.create({
      collection: 'inventory-vouchers',
      data: {
        type: v.type,
        status: 'draft',
        docDate: `${day}T12:00:00.000Z`,
        supplier: idOf(v.supplier as Ref),
        invoiceSymbol: v.invoiceSymbol,
        invoiceNo: v.invoiceNo,
        invoiceDate: v.invoiceDate,
        sourceVoucher: idOf(v.sourceVoucher as Ref),
        order: idOf(v.order as Ref),
        reason: v.reason,
        lines: linesOf(v).map(({ product, qty, unitCost, vatRate, note }) => ({ product, qty, unitCost, vatRate, note })),
      },
      req: tx,
      overrideAccess: true,
      depth: 0,
    })
    return { id: copy.id }
  })
}
