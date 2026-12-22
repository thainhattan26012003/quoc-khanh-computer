import { getPayload, type Payload, type PayloadRequest } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { staffTodoEndpoint } from '@/endpoints/staff/todo'
import { staffEndpoints } from '@/admin/endpoints'
import { loadTodo, type Todo } from '@/lib/staff/todo'
import { dayOnly, newProduct, vnDayAgo } from '../helpers/inventory'

let payload: Payload
let user: { id: number; collection: 'users' }
const run = Date.now().toString(36)

const reqOf = (extra: Record<string, unknown>) =>
  ({ payload, context: {}, ...extra }) as unknown as PayloadRequest

async function getTodo(who: typeof user | null) {
  const res = await staffTodoEndpoint.handler(reqOf({ user: who }))
  return {
    status: res.status,
    cache: res.headers.get('Cache-Control'),
    body: (await res.json()) as Todo | { error: string },
  }
}

// CSDL kiểm thử dùng chung với các bộ test khác: so số trước/sau khi tạo dữ liệu, không so số tuyệt đối.
describe('loadTodo và GET /api/staff/todo', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    const u = await payload.create({
      collection: 'users',
      data: { email: `todo-${run}@test.local`, password: 'Passw0rd!x', name: 'Todo' },
    })
    user = { id: u.id, collection: 'users' }
  })

  it('đếm đơn mới, phiếu nháp, mã hết hàng, sắp hết và có tồn chưa có giá vốn', async () => {
    const before = await loadTodo(payload, new Date())

    // Sản phẩm tạo thẳng bằng server code: stockQty/avgCost không qua phiếu (ghi đè tạm cho test).
    const out = await newProduct(payload, { stockQty: 0 })
    await newProduct(payload, { stockQty: 2, lowStockThreshold: 3 })
    await newProduct(payload, { stockQty: 5, avgCost: 0, lowStockThreshold: 3 })
    await payload.create({
      collection: 'orders',
      data: {
        source: 'store',
        status: 'new',
        customerName: 'Khách todo',
        payment: 'cod',
        lines: [{ product: out.id, nameSnapshot: 'x', unitPrice: 100000, qty: 1 }],
      } as never,
      overrideAccess: true,
    })
    await payload.create({
      collection: 'inventory-vouchers',
      data: {
        type: 'opening',
        status: 'draft',
        docDate: dayOnly(vnDayAgo(0)),
        lines: [{ product: out.id, qty: 1, unitCost: 1000 }],
      } as never,
      user,
      overrideAccess: false,
    })

    const after = await loadTodo(payload, new Date())
    expect(after.newOrders - before.newOrders).toBe(1)
    expect(after.draftVouchers - before.draftVouchers).toBe(1)
    expect(after.outOfStock - before.outOfStock).toBe(1)
    // Tồn 2 (ngưỡng 3) là sắp hết; tồn 5 (ngưỡng 3) không.
    expect(after.lowStock - before.lowStock).toBe(1)
    // Tồn 2 và tồn 5 đều có tồn mà giá vốn 0.
    expect(after.costMissing - before.costMissing).toBeGreaterThanOrEqual(1)
    expect(after.negativeStock - before.negativeStock).toBe(0)

    // Endpoint trả đúng các số đó.
    const res = await getTodo(user)
    expect(res.status).toBe(200)
    expect(res.cache).toBe('no-store')
    expect(res.body).toEqual(await loadTodo(payload, new Date()))
  })

  it('tồn âm được đếm riêng, không tính là hết hàng hay sắp hết', async () => {
    const before = await loadTodo(payload, new Date())
    await newProduct(payload, { stockQty: -2 })
    const after = await loadTodo(payload, new Date())
    expect(after.negativeStock - before.negativeStock).toBe(1)
    expect(after.outOfStock - before.outOfStock).toBe(0)
    expect(after.lowStock - before.lowStock).toBe(0)
  })

  it('chưa đăng nhập: 401, không lộ số', async () => {
    const res = await getTodo(null)
    expect(res.status).toBe(401)
    expect(res.body).toEqual({ error: 'unauthorized' })
    expect(res.cache).toBe('no-store')
  })

  it('mọi endpoint /api/staff/* đã đăng ký: chưa đăng nhập 401, đường dẫn đúng mục 5.3', async () => {
    const paths = staffEndpoints.map((e) => `${e.method.toUpperCase()} ${e.path}`).sort()
    expect(paths).toEqual(
      [
        'GET /staff/todo',
        'GET /staff/search',
        'GET /staff/products-index',
        'GET /staff/vouchers/:id/preview',
        'GET /staff/suppliers/:id/summary',
        'GET /staff/products/:id/stock',
        'GET /staff/export/ton-kho',
        'GET /staff/export/so-kho',
        'GET /staff/inbox',
        'GET /staff/inbox/:id',
        'POST /staff/inbox/:id/reply',
        'POST /staff/inbox/:id/status',
      ].sort(),
    )
    for (const e of staffEndpoints) {
      const res = await e.handler(reqOf({ user: null, routeParams: { id: '1' }, query: {} }))
      expect(res.status, e.path).toBe(401)
      expect(res.headers.get('Cache-Control'), e.path).toBe('no-store')
      expect(await res.json(), e.path).toEqual({ error: 'unauthorized' })
    }
  })
})
