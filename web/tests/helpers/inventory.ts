import { createLocalReq, type Payload } from 'payload'

import { postVoucher } from '@/lib/inventory/vouchers'
import { vnDay } from '@/lib/inventory/voucherTypes'
import type { InventoryVoucher, Product, User } from '@/payload-types'

const run = Date.now().toString(36)
let seq = 0

export type StaffUser = Pick<User, 'id'> & { collection: 'users' }

const DAY = 86400_000

/** The Vietnam day (`YYYY-MM-DD`) `n` days before today; negative is after today. */
export const vnDayAgo = (n: number) => vnDay(new Date(Date.now() - n * DAY))

/** A Payload dayOnly value (12:00 UTC, as the admin day picker stores it) for a `YYYY-MM-DD` Vietnam day. */
export const dayOnly = (day: string) => `${day}T12:00:00.000Z`

/** A published product with no stock, made by server code. */
export async function newProduct(payload: Payload, over: Record<string, unknown> = {}): Promise<Product> {
  const n = seq++
  return payload.create({
    collection: 'products',
    data: { name: `Kho ${run}-${n}`, sku: `KHO-${run}-${n}`, price: 100000, status: 'published', stockQty: 0, ...over } as never,
    overrideAccess: true,
    context: { skipRevalidate: true },
  })
}

const suppliers = new WeakMap<Payload, number>()
async function testSupplier(payload: Payload): Promise<number> {
  const known = suppliers.get(payload)
  if (known) return known
  const s = await payload.create({ collection: 'suppliers', data: { name: `NCC kiểm thử ${run}`, taxCode: '0312345678' }, overrideAccess: true })
  suppliers.set(payload, s.id)
  return s.id
}

/**
 * A purchase voucher (NM) drafted by `user` and posted through the voucher service; returns it as saved.
 * `docDate` is a Vietnam day `YYYY-MM-DD` (default today).
 */
export async function postPurchase(
  payload: Payload,
  user: StaffUser,
  lines: { product: number; qty: number; unitCost: number; vatRate?: number }[],
  docDate: string = vnDayAgo(0),
  extra: Record<string, unknown> = {},
): Promise<InventoryVoucher> {
  const draft = await payload.create({
    collection: 'inventory-vouchers',
    data: { type: 'purchase', status: 'draft', supplier: await testSupplier(payload), docDate: dayOnly(docDate), lines, ...extra } as never,
    user,
    overrideAccess: false,
  })
  const req = await createLocalReq({ user: user as User & { collection: 'users' }, context: { skipRevalidate: true } }, payload)
  await postVoucher(req, draft.id)
  return payload.findByID({ collection: 'inventory-vouchers', id: draft.id, depth: 0, overrideAccess: true })
}
