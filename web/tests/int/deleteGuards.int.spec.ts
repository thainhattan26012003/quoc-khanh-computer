import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'

let payload: Payload
const run = Date.now().toString(36)
let seq = 0

const product = (over: Record<string, unknown> = {}) =>
  payload.create({
    collection: 'products',
    data: { name: `DG ${run}-${seq}`, sku: `DG-${run}-${seq++}`, price: 100000, status: 'published', stockQty: 5, ...over } as never,
    overrideAccess: true,
    context: { skipRevalidate: true },
  })
const order = (p: { id: number | string }, over: Record<string, unknown> = {}) =>
  payload.create({
    collection: 'orders',
    data: { source: 'store', customerName: 'Khách', payment: 'cod', lines: [{ product: p.id, nameSnapshot: 'x', unitPrice: 1000, qty: 2 }], ...over } as never,
    overrideAccess: true,
  })
const stockOf = async (id: number | string) => (await payload.findByID({ collection: 'products', id, overrideAccess: true })).stockQty
const exists = async (id: number | string) => (await payload.count({ collection: 'orders', where: { id: { equals: id } }, overrideAccess: true })).totalDocs === 1

describe('delete guards', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
  })

  it('refuses to delete a confirmed order and leaves stock deducted', async () => {
    const p = await product()
    const o = await order(p, { status: 'confirmed' })
    expect(await stockOf(p.id)).toBe(3)
    await expect(payload.delete({ collection: 'orders', id: o.id, overrideAccess: true })).rejects.toThrow(/Hủy đơn/)
    expect(await exists(o.id)).toBe(true)
    expect(await stockOf(p.id)).toBe(3)
  })

  it('allows deleting an order that never moved stock: new, or cancelled before it was confirmed', async () => {
    const p = await product()
    const fresh = await order(p)
    await payload.delete({ collection: 'orders', id: fresh.id, overrideAccess: true })
    expect(await exists(fresh.id)).toBe(false)

    const dropped = await order(p)
    await payload.update({ collection: 'orders', id: dropped.id, data: { status: 'cancelled' }, overrideAccess: true })
    await payload.delete({ collection: 'orders', id: dropped.id, overrideAccess: true })
    expect(await exists(dropped.id)).toBe(false)
    expect(await stockOf(p.id)).toBe(5)
  })

  it('refuses to delete a confirmed-then-cancelled order, and its ledger rows keep the order', async () => {
    const p = await product()
    const o = await order(p, { status: 'confirmed' })
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'cancelled' }, overrideAccess: true })
    expect(await stockOf(p.id)).toBe(5)
    await expect(payload.delete({ collection: 'orders', id: o.id, overrideAccess: true })).rejects.toThrow(
      'Đơn đã từng trừ kho, không xóa được. Đơn hủy vẫn được giữ trong sổ kho.',
    )
    expect(await exists(o.id)).toBe(true)
    const rows = await payload.find({ collection: 'stock-movements', where: { product: { equals: p.id }, reason: { in: ['sale', 'cancel_restore'] } }, pagination: false, depth: 0, overrideAccess: true })
    expect(rows.docs.map((m) => [m.reason, m.qtyChange, m.order]).sort()).toEqual([
      ['cancel_restore', 2, o.id],
      ['sale', -2, o.id],
    ])
    expect(await stockOf(p.id)).toBe(5)
  })

  it('refuses to delete an order that an inventory voucher names, even a draft one', async () => {
    const p = await product()
    const o = await order(p)
    const kt = await payload.create({ collection: 'inventory-vouchers', data: { type: 'customer_return', order: o.id, lines: [{ product: p.id, qty: 1 }] } as never, overrideAccess: true })
    await expect(payload.delete({ collection: 'orders', id: o.id, overrideAccess: true })).rejects.toThrow('Đơn đang có trong phiếu kho (khách trả hàng), không xóa được.')
    expect(await exists(o.id)).toBe(true)
    await payload.delete({ collection: 'inventory-vouchers', id: kt.id, overrideAccess: true })
    await payload.delete({ collection: 'orders', id: o.id, overrideAccess: true })
    expect(await exists(o.id)).toBe(false)
  })

  it('orders cannot be duplicated from the admin', async () => {
    const { Orders } = await import('@/collections/Orders')
    expect(Orders.disableDuplicate).toBe(true)
  })

  it('refuses to delete a product that has stock-ledger or order history, allows a clean one', async () => {
    const withStock = await product() // initial stock writes a ledger row
    await expect(payload.delete({ collection: 'products', id: withStock.id, overrideAccess: true })).rejects.toThrow(/chuyển sang Nháp/)
    const sold = await product({ stockQty: 0 })
    await order(sold)
    await expect(payload.delete({ collection: 'products', id: sold.id, overrideAccess: true })).rejects.toThrow(/chuyển sang Nháp/)
    const clean = await product({ stockQty: 0 })
    await payload.delete({ collection: 'products', id: clean.id, overrideAccess: true, context: { skipRevalidate: true } })
    expect((await payload.count({ collection: 'products', where: { id: { equals: clean.id } }, overrideAccess: true })).totalDocs).toBe(0)
  })

  it('refuses to delete a product that is on an inventory voucher, even a draft one', async () => {
    const p = await product({ stockQty: 0 })
    const v = await payload.create({ collection: 'inventory-vouchers', data: { type: 'stocktake', lines: [{ product: p.id, qty: 1 }] } as never, overrideAccess: true })
    await expect(payload.delete({ collection: 'products', id: p.id, overrideAccess: true, context: { skipRevalidate: true } })).rejects.toThrow(
      'Sản phẩm đang có trong phiếu kho, không xóa được.',
    )
    expect((await payload.count({ collection: 'products', where: { id: { equals: p.id } }, overrideAccess: true })).totalDocs).toBe(1)
    // Once the draft is gone the product is clean again.
    await payload.delete({ collection: 'inventory-vouchers', id: v.id, overrideAccess: true })
    await payload.delete({ collection: 'products', id: p.id, overrideAccess: true, context: { skipRevalidate: true } })
    expect((await payload.count({ collection: 'products', where: { id: { equals: p.id } }, overrideAccess: true })).totalDocs).toBe(0)
  })

  it('a stockQty change through a product update is refused with the voucher message', async () => {
    const p = await product()
    const err = await payload.update({ collection: 'products', id: p.id, data: { stockQty: 9 }, overrideAccess: true }).catch((e) => e)
    expect(JSON.stringify(err.data?.errors)).toContain('Tồn kho chỉ đổi qua phiếu kho')
    expect(await stockOf(p.id)).toBe(5)
  })
})
