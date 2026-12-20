import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { loadOverview } from '@/lib/staff/overview'
import { resolveRange } from '@/lib/staff/period'
import { loadTodo } from '@/lib/staff/todo'

// Tổng quan cũ (lib/admin/dashboard.ts, đã xóa ở T16) có hai điều staffOverview.int.spec.ts chưa phủ: doanh thu tách
// đúng ở nửa đêm giờ Việt Nam và ranh giới tháng, và đơn báo shop thất bại được đếm. Kiểm lại trên loadOverview/loadTodo.

let payload: Payload
const run = Date.now().toString(36)
let seq = 0
const phone = () => `09${String(Date.now() % 1e5).padStart(5, '0')}${String(seq++ % 1000).padStart(3, '0')}`

async function product() {
  return payload.create({
    collection: 'products',
    data: { name: `Dash ${run}-${seq}`, sku: `D-${run}-${seq++}-${Math.random().toString(36).slice(2, 7)}`, price: 990000, status: 'draft', stockQty: 1000 } as never,
    overrideAccess: true,
    context: { skipRevalidate: true },
  })
}

async function order(p: { id: number; name: string }, status: string, over: Record<string, unknown> = {}) {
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

describe('Tổng quan: ranh giới ngày và việc tồn đọng', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
  })

  it('doanh thu tách đúng ở nửa đêm giờ Việt Nam và ranh giới tháng', async () => {
    const p = await product()
    const mk = async (price: number, confirmedAt: string) => {
      const o = await order(p, 'confirmed', { lines: [{ product: p.id, nameSnapshot: p.name, unitPrice: price, qty: 1 }] })
      // Bỏ qua hook (hook đóng confirmedAt = bây giờ) để đặt đơn vào đúng thời điểm cần.
      await payload.db.updateOne({ collection: 'orders', id: o.id, data: { confirmedAt }, returning: false })
    }
    // Năm xa: chỉ dòng của test này rơi vào đây; so trước/sau để chạy lại vẫn đúng.
    const at = new Date('2031-03-15T10:00:00.000Z')
    const today = resolveRange('today', undefined, undefined, at)
    const month = resolveRange('month', undefined, undefined, at)
    expect(today).toMatchObject({ from: '2031-03-15', to: '2031-03-15', prevFrom: '2031-03-14' })
    expect(month).toMatchObject({ from: '2031-03-01', prevFrom: '2031-02-01', prevTo: '2031-02-28' })
    const before = { today: await loadOverview(payload, today, at), month: await loadOverview(payload, month, at) }
    await mk(100000, '2031-03-14T16:59:59.000Z') // 23:59:59 giờ VN ngày 14/3
    await mk(200000, '2031-03-14T17:00:00.000Z') // 00:00:00 giờ VN ngày 15/3
    await mk(400000, '2031-02-28T16:59:59.000Z') // 23:59:59 giờ VN ngày 28/2 (tháng trước)
    await mk(800000, '2031-02-28T17:00:00.000Z') // 00:00:00 giờ VN ngày 1/3
    const d = await loadOverview(payload, today, at)
    const m = await loadOverview(payload, month, at)
    expect(d.revenue.value - before.today.revenue.value).toBe(200000)
    expect(d.revenue.prev - before.today.revenue.prev).toBe(100000) // kỳ trước của "hôm nay" là hôm qua
    expect(m.revenue.value - before.month.revenue.value).toBe(100000 + 200000 + 800000)
    expect(m.revenue.prev - before.month.revenue.prev).toBe(400000)
    expect(m.orders.value - before.month.orders.value).toBe(3)
  })

  it('đơn mới và đơn chưa báo được shop (7 ngày) được đếm; đơn hủy không tính', async () => {
    const now = new Date()
    const before = await loadTodo(payload, now)
    const p = await product()
    await order(p, 'new')
    await order(p, 'new', { notifyStatus: 'email_only' })
    const cancelled = await order(p, 'new')
    await payload.update({ collection: 'orders', id: cancelled.id, data: { status: 'cancelled' }, overrideAccess: true })
    const after = await loadTodo(payload, new Date())
    expect(after.newOrders - before.newOrders).toBe(2)
    expect(after.notifyFailed - before.notifyFailed).toBe(1)
  })
})
