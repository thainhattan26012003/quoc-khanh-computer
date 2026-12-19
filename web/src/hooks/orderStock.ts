import { ValidationError, type CollectionAfterChangeHook, type CollectionBeforeChangeHook, type CollectionBeforeValidateHook, type PayloadRequest } from 'payload'

import { generateOrderCode } from '@/lib/domain/orderCode'
import { canTransition } from '@/lib/domain/orderStatus'
import { normalizePhoneVN } from '@/lib/domain/phone'
import { computeTotals } from '@/lib/domain/totals'
import type { OrderStatus } from '@/lib/domain/types'
import { readVatRows, vatRateOn } from '@/lib/inventory/vat'

import { adjustStock } from './adjustStock'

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

type OrderLine = { id?: string | null; product?: number | { id: number } | null; vatRate?: number | null }
const productIdOf = (ref: OrderLine['product']) => (ref && typeof ref === 'object' ? ref.id : ref)

/**
 * Each line keeps the VAT rate it got when it was made: the product's rate, else the default table now.
 * A line sent without its rate (an API edit) keeps the saved one when it is the same line for the same product.
 */
async function snapshotVatRates(lines: OrderLine[], saved: OrderLine[] | undefined, req: PayloadRequest) {
  const savedById = new Map((saved ?? []).filter((l) => l.id).map((l) => [l.id, l]))
  const blank: OrderLine[] = []
  for (const l of lines) {
    if (l.vatRate != null) continue
    const prior = l.id ? savedById.get(l.id) : undefined
    if (prior?.vatRate != null && productIdOf(prior.product) === productIdOf(l.product)) l.vatRate = prior.vatRate
    else blank.push(l)
  }
  if (!blank.length) return
  const ids = [...new Set(blank.map((l) => productIdOf(l.product)).filter((id): id is number => id != null))]
  const found = await req.payload.find({ collection: 'products', where: { id: { in: ids } }, select: { vatRate: true }, depth: 0, pagination: false, req, overrideAccess: true })
  const productRate = new Map(found.docs.map((p) => [p.id, p.vatRate]))
  const fallback = vatRateOn(await readVatRows(req), new Date())
  for (const l of blank) l.vatRate = productRate.get(productIdOf(l.product) as number) ?? fallback
}

/** Status machine, totals, timestamps and the VAT snapshot. Stock moves in afterChange (needs the order id). */
export const orderBeforeChange: CollectionBeforeChangeHook = async ({ data, originalDoc, operation, req }) => {
  // originalDoc is read under the row lock taken in beforeOperation (lockRowsBeforeUpdate), so it is current.
  const from = (operation === 'create' ? 'new' : originalDoc?.status) as OrderStatus
  const to = (data.status ?? from) as OrderStatus

  if (Array.isArray(data.lines)) {
    await snapshotVatRates(data.lines, operation === 'update' ? originalDoc?.lines : undefined, req)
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
 * Reconciles the stock ledger to the saved order on every write, inside the same transaction (same req):
 * target per product is -qty while the order is confirmed/shipping/completed, else 0, and the current
 * value is the sum of this order's movements. A status change, a line edit on a confirmed order, or a
 * cancel all come out of the same difference; restores come from ledger rows.
 */
export const orderAfterChange: CollectionAfterChangeHook = async ({ doc: written, req }) => {
  // `written` has been through afterRead with the caller's select, so it may lack status or lines: read the saved row.
  const doc = await req.payload.findByID({ collection: 'orders', id: written.id, depth: 0, req, overrideAccess: true, select: { status: true, lines: true } })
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
  for (const [productId, target] of [...wanted].sort(([a], [b]) => a - b)) {
    const diff = target - (current.get(productId) ?? 0)
    if (diff === 0) continue
    await adjustStock(req, productId, diff, { sale: true })
    await req.payload.create({
      collection: 'stock-movements',
      data: { product: productId, qtyChange: diff, reason: diff < 0 ? 'sale' : 'cancel_restore', order: doc.id, user: userId, occurredAt: new Date().toISOString() },
      req,
      overrideAccess: true,
    })
  }
  return written
}
