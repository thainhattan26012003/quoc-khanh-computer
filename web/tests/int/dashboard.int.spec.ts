import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { getDashboardData } from '@/lib/admin/dashboard'
import { newProduct, postPurchase, type StaffUser } from '../helpers/inventory'

let payload: Payload
const run = Date.now().toString(36)
let seq = 0
const phone = () => `09${String(Date.now() % 1e5).padStart(5, '0')}${String(seq++ % 1000).padStart(3, '0')}`

async function product(over: Record<string, unknown> = {}) {
  return payload.create({
    collection: 'products',
    data: {
      name: `Dash ${run}-${seq}`,
      sku: `D-${run}-${seq++}-${Math.random().toString(36).slice(2, 7)}`,
      price: 990000,
      status: 'published',
      stockQty: 10,
      ...over,
    } as never,
    overrideAccess: true,
    context: { skipRevalidate: true },
  })
}

async function order(p: { id: number | string; name: string }, status: string, over: Record<string, unknown> = {}) {
  return payload.create({
    collection: 'orders',
    data: {
      source: 'store',
      status,
      customerName: 'Khách Dash',
      phone: phone(),
      payment: 'cod',
      lines: [{ product: p.id, nameSnapshot: p.name, unitPrice: 990000, qty: 1 }],
      ...over,
    } as never,
    overrideAccess: true,
  })
}

describe('getDashboardData', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
  })

  it('counts new orders, revenue (excluding cancelled), low stock, top sellers, notify failures', async () => {
    const now = new Date()
    const before = await getDashboardData(payload, now)

    const p = await product({ stockQty: 200 })
    const low = await product({ stockQty: -5, lowStockThreshold: 3 })
    await order(p, 'new')
    await order(p, 'new', { notifyStatus: 'email_only' })
    // qty 99 x 10.000 = 990.000: stays in the top-10 even when other suites left sold products in the shared DB.
    await order(p, 'confirmed', { lines: [{ product: p.id, nameSnapshot: p.name, unitPrice: 10000, qty: 99 }] })
    const cancelled = await order(p, 'new')
    await payload.update({ collection: 'orders', id: cancelled.id, data: { status: 'cancelled' }, overrideAccess: true })

    const after = await getDashboardData(payload, new Date())
    expect(after.newOrders - before.newOrders).toBe(2)
    expect(after.notifyFailed - before.notifyFailed).toBe(1)
    expect(after.revenueToday - before.revenueToday).toBe(990000)
    expect(after.revenueMonth - before.revenueMonth).toBe(990000)
    expect(after.lowStock.find((x) => x.id === low.id)).toMatchObject({ name: low.name, stockQty: -5 })
    expect(after.lowStock.find((x) => x.id === p.id)).toBeUndefined()
    expect(after.lowStock.length).toBeLessThanOrEqual(10)
    expect(after.lowStock.map((x) => x.stockQty)).toEqual([...after.lowStock.map((x) => x.stockQty)].sort((a, b) => a - b))
    expect(after.topSellers.length).toBeLessThanOrEqual(10)
    const top = after.topSellers.find((x) => x.id === p.id)
    expect(top?.qty).toBe(99)
  })

  it('inventoryValue grows by the value of a posted purchase', async () => {
    const u = await payload.create({ collection: 'users', data: { email: `dash-${run}@test.local`, password: 'Passw0rd!x', name: 'Dash' } })
    const staff: StaffUser = { id: u.id, collection: 'users' }
    const p = await newProduct(payload)
    const before = await getDashboardData(payload, new Date())
    await postPurchase(payload, staff, [{ product: p.id, qty: 3, unitCost: 250000 }])
    const after = await getDashboardData(payload, new Date())
    expect(after.inventoryValue - before.inventoryValue).toBe(750000)
    expect(typeof after.grossProfitMonth).toBe('number')
  })

  it('splits revenue exactly at Vietnam midnight and month boundaries', async () => {
    const p = await product({ stockQty: 1000 })
    const mk = async (price: number, confirmedAt: string) => {
      const o = await order(p, 'confirmed', { lines: [{ product: p.id, nameSnapshot: p.name, unitPrice: price, qty: 1 }] })
      // Bypass hooks (they stamp confirmedAt = now) to place the order at an exact instant.
      await payload.db.updateOne({ collection: 'orders', id: o.id, data: { confirmedAt }, returning: false })
    }
    const at = new Date('2031-03-15T10:00:00.000Z') // far future: only this test's rows land here; delta keeps reruns exact
    const before = await getDashboardData(payload, at)
    await mk(100000, '2031-03-14T16:59:59.000Z') // 23:59:59 VN on Mar 14
    await mk(200000, '2031-03-14T17:00:00.000Z') // 00:00:00 VN on Mar 15
    await mk(400000, '2031-02-28T16:59:59.000Z') // 23:59:59 VN on Feb 28 (previous month)
    await mk(800000, '2031-02-28T17:00:00.000Z') // 00:00:00 VN on Mar 1
    const d = await getDashboardData(payload, at)
    expect(d.revenueToday - before.revenueToday).toBe(200000)
    expect(d.revenueMonth - before.revenueMonth).toBe(100000 + 200000 + 800000)
  })

  it('survives an order line whose product is null', async () => {
    // The DB forbids deleting a product that orders reference, but the lines.product relation can still
    // arrive null at depth 0 (legacy rows); simulate it and expect the dashboard to skip the line.
    const orderDoc = { id: 1, total: 5000, confirmedAt: new Date().toISOString(), lines: [{ product: null, nameSnapshot: 'Đã xóa', unitPrice: 5000, qty: 1 }] }
    const fake = new Proxy(payload, {
      get: (t, k) =>
        k === 'find'
          ? async (args: { collection: string }) => (args.collection === 'orders' ? { docs: [orderDoc] } : t.find(args as never))
          : (t as never)[k],
    })
    const d = await getDashboardData(fake, new Date())
    expect(d.revenueMonth).toBe(5000)
    expect(d.topSellers).toEqual([])
  })
})
