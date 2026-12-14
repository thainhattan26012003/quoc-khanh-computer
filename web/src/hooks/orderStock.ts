import { ValidationError, type CollectionAfterChangeHook, type CollectionBeforeChangeHook, type CollectionBeforeValidateHook, type PayloadRequest } from 'payload'

import { sql } from '@payloadcms/db-postgres/drizzle'

import { generateOrderCode } from '@/lib/domain/orderCode'
import { canTransition, stockEffect } from '@/lib/domain/orderStatus'
import { normalizePhoneVN } from '@/lib/domain/phone'
import { computeTotals } from '@/lib/domain/totals'
import type { OrderStatus } from '@/lib/domain/types'

const fail = (path: string, message: string) => new ValidationError({ errors: [{ message, path }] })

/** Order code and phone normalisation; runs before required-field validation. */
export const orderBeforeValidate: CollectionBeforeValidateHook = async ({ data, operation, req }) => {
  if (!data) return data
  if (typeof data.phone === 'string' && data.phone.trim() === '') data.phone = null // blank means unset (optional for zalo/store)
  if (typeof data.phone === 'string') {
    const phone = normalizePhoneVN(data.phone)
    if (!phone) throw fail('phone', 'Số điện thoại không hợp lệ')
    data.phone = phone
  }
  if (operation === 'create' && !data.code) {
    for (let i = 0; i < 5; i++) {
      const code = generateOrderCode(new Date(), Math.random)
      const clash = await req.payload.count({
        collection: 'orders',
        where: { code: { equals: code } },
        req,
        overrideAccess: true,
      })
      if (clash.totalDocs === 0) {
        data.code = code
        break
      }
    }
    if (!data.code) throw new Error('Không tạo được mã đơn, thử lại')
  }
  return data
}

type Tx = { execute: (q: unknown) => Promise<{ rows: { status?: string }[] }> }

/**
 * originalDoc is read before the row lock, so a racing update can leave it stale.
 * Lock the row inside this operation's transaction and re-read the committed status.
 */
async function lockedStatus(req: PayloadRequest, id: number | string, fallback: OrderStatus): Promise<OrderStatus> {
  const db = req.payload.db as unknown as { drizzle: Tx; sessions?: Record<string, { db: Tx }> }
  if (!req.transactionID) return fallback
  const tx = db.sessions?.[String(await req.transactionID)]?.db
  if (!tx) return fallback
  const res = await tx.execute(sql`SELECT status FROM orders WHERE id = ${id} FOR UPDATE`)
  return (res.rows[0]?.status as OrderStatus | undefined) ?? fallback
}

/** Status machine, totals and timestamps. Stock moves in afterChange (needs the order id). */
export const orderBeforeChange: CollectionBeforeChangeHook = async ({ data, originalDoc, operation, req }) => {
  let from = (operation === 'create' ? 'new' : originalDoc?.status) as OrderStatus
  if (operation === 'update' && data.status && originalDoc?.id != null) {
    from = await lockedStatus(req, originalDoc.id, from)
  }
  req.context.orderFromStatus = from
  const to = (data.status ?? from) as OrderStatus

  if (Array.isArray(data.lines)) {
    const { subtotal, total } = computeTotals(data.lines)
    data.subtotal = subtotal
    data.total = total
  }

  if (to !== from) {
    if (!canTransition(from, to)) throw fail('status', `Không thể chuyển từ ${from} sang ${to}`)
    const now = new Date().toISOString()
    if (to === 'confirmed') data.confirmedAt = now
    if (to === 'cancelled') data.cancelledAt = now
    if (to === 'shipping') {
      const address = data.address ?? originalDoc?.address
      const tracking = data.trackingCode ?? originalDoc?.trackingCode
      if (address && !tracking) throw fail('trackingCode', 'Cần nhập mã vận đơn khi chuyển sang đang giao')
    }
  }
  return data
}

/**
 * Reconciles the stock ledger to the order's status inside the same transaction (same req):
 * target per product is -qty while the order is confirmed/shipping/completed, else 0, and the
 * current value is the sum of this order's movements. Restores therefore come from ledger rows.
 * Read-modify-write of stockQty is fine for phase 1 (3 staff users).
 */
export const orderAfterChange: CollectionAfterChangeHook = async ({ doc, operation, req }) => {
  const from = (req.context.orderFromStatus ?? 'new') as OrderStatus
  delete req.context.orderFromStatus
  if (operation === 'update' && from === doc.status) return doc

  const active = ['confirmed', 'shipping', 'completed'].includes(doc.status)
  const wanted = new Map<number, number>()
  for (const line of (doc.lines ?? []) as { product: number | { id: number }; qty: number }[]) {
    const id = typeof line.product === 'object' ? line.product.id : line.product
    wanted.set(id, (wanted.get(id) ?? 0) - (active ? line.qty : 0))
  }
  const prior = await req.payload.find({
    collection: 'stock-movements',
    where: { order: { equals: doc.id } },
    pagination: false,
    depth: 0,
    req,
    overrideAccess: true,
  })
  const current = new Map<number, number>()
  for (const m of prior.docs) {
    const id = typeof m.product === 'object' ? m.product.id : m.product
    current.set(id, (current.get(id) ?? 0) + m.qtyChange)
    if (!wanted.has(id)) wanted.set(id, 0)
  }

  const userId = req.user?.collection === 'users' ? req.user.id : undefined
  for (const [productId, target] of wanted) {
    const diff = target - (current.get(productId) ?? 0)
    if (diff === 0) continue
    const product = await req.payload.findByID({ collection: 'products', id: productId, depth: 0, req, overrideAccess: true })
    await req.payload.update({
      collection: 'products',
      id: productId,
      data: {
        stockQty: (product.stockQty ?? 0) + diff,
        soldCount: Math.max(0, (product.soldCount ?? 0) - diff),
      },
      req,
      overrideAccess: true,
      depth: 0,
      context: { stockFromOrder: true },
    })
    await req.payload.create({
      collection: 'stock-movements',
      data: { product: productId, qtyChange: diff, reason: diff < 0 ? 'sale' : 'cancel_restore', order: doc.id, user: userId },
      req,
      overrideAccess: true,
    })
  }
  return doc
}
