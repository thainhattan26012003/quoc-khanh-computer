import { getPayload, type Payload, type PayloadRequest } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import { sql } from '@payloadcms/db-postgres/drizzle'

import config from '@/payload.config'
import { dbOf } from '@/lib/inventory/ledger'
import { staffSearchEndpoint } from '@/endpoints/staff/search'
import { escapeLike, staffSearch, type StaffSearch } from '@/lib/staff/search'
import type { InventoryVoucher, Order } from '@/payload-types'
import { newProduct, postPurchase, type StaffUser } from '../helpers/inventory'

let payload: Payload
let user: StaffUser
let voucher: InventoryVoucher
let order: Order
let supplierId: number
const run = Date.now().toString(36)
// Số điện thoại riêng cho lần chạy này (CSDL kiểm thử dùng chung): 09 + 8 chữ số.
const phone = `09${String(Date.now()).slice(-8)}`

const reqOf = (extra: Record<string, unknown>) =>
  ({ payload, context: { skipRevalidate: true }, ...extra }) as unknown as PayloadRequest

async function callSearch(q: unknown, who: StaffUser | null = user) {
  const res = await staffSearchEndpoint.handler(reqOf({ user: who, query: { q } }))
  return {
    status: res.status,
    cache: res.headers.get('Cache-Control'),
    body: (await res.json()) as StaffSearch & { error?: string },
  }
}

const EMPTY: StaffSearch = { vouchers: [], orders: [], suppliers: [] }

describe('staffSearch và GET /api/staff/search', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    const u = await payload.create({
      collection: 'users',
      data: { email: `search-${run}@test.local`, password: 'Passw0rd!x', name: 'Tìm' },
    })
    user = { id: u.id, collection: 'users' }
    const product = await newProduct(payload)
    voucher = await postPurchase(payload, user, [{ product: product.id, qty: 2, unitCost: 100000 }])
    order = await payload.create({
      collection: 'orders',
      data: {
        source: 'store',
        status: 'new',
        customerName: `Khách tìm ${run}`,
        phone,
        payment: 'cod',
        lines: [{ product: product.id, nameSnapshot: 'x', unitPrice: 100000, qty: 1 }],
      } as never,
      overrideAccess: true,
    })
    const s = await payload.create({
      collection: 'suppliers',
      data: { name: `Công ty Tấn Hưng ${run}` },
      overrideAccess: true,
    })
    supplierId = s.id
  })

  it('số phiếu: "NM-26" ra phiếu nhập mua vừa ghi sổ, gõ chữ thường cũng ra', async () => {
    expect(voucher.code).toMatch(/^NM-\d{4}-\d{4}$/)
    const r = await staffSearch(payload, voucher.code!.slice(0, 5))
    expect(r.vouchers.length).toBeLessThanOrEqual(5)
    // Mới nhất trước: phiếu vừa ghi sổ nằm trong 5 kết quả đầu.
    expect(r.vouchers).toContainEqual({
      id: voucher.id,
      code: voucher.code,
      type: 'purchase',
      status: 'posted',
    })
    const exact = await staffSearch(payload, voucher.code!.toLowerCase())
    expect(exact.vouchers).toEqual([
      { id: voucher.id, code: voucher.code, type: 'purchase', status: 'posted' },
    ])
  })

  it('mã đơn và số điện thoại ra đơn; số điện thoại gõ có dấu cách hoặc +84 cũng ra', async () => {
    const hit = { id: order.id, code: order.code, customerName: `Khách tìm ${run}`, status: 'new' }
    expect((await staffSearch(payload, order.code)).orders).toEqual([hit])
    expect((await staffSearch(payload, phone)).orders).toEqual([hit])
    const spaced = `${phone.slice(0, 4)} ${phone.slice(4, 7)} ${phone.slice(7)}`
    expect((await staffSearch(payload, spaced)).orders).toEqual([hit])
    expect((await staffSearch(payload, `+84 ${phone.slice(1)}`)).orders).toEqual([hit])
  })

  it('đơn theo tên khách', async () => {
    const r = await staffSearch(payload, `Khách tìm ${run}`)
    expect(r.orders).toEqual([
      { id: order.id, code: order.code, customerName: `Khách tìm ${run}`, status: 'new' },
    ])
  })

  it('số điện thoại lưu nguyên văn có dấu cách (đơn cũ) vẫn khớp khi gõ đúng như vậy', async () => {
    const raw = `0938 ${String(Date.now()).slice(-3)} ${run.slice(-3)}`
    const product = await newProduct(payload)
    const old = await payload.create({
      collection: 'orders',
      data: {
        source: 'store',
        status: 'new',
        customerName: `Khách cũ ${run}`,
        payment: 'cod',
        lines: [{ product: product.id, nameSnapshot: 'x', unitPrice: 100000, qty: 1 }],
      } as never,
      overrideAccess: true,
    })
    // Đơn tạo trước khi có bước chuẩn hóa số: ghi thẳng vào CSDL, không qua hook.
    const db = await dbOf({ payload })
    await db.execute(sql`UPDATE orders SET phone = ${raw} WHERE id = ${old.id}`)
    expect((await staffSearch(payload, raw)).orders.map((o) => o.id)).toContain(old.id)
  })

  it('tên nhà cung cấp, không cần gõ dấu', async () => {
    const hit = { id: supplierId, name: `Công ty Tấn Hưng ${run}` }
    expect((await staffSearch(payload, `Tấn Hưng ${run}`)).suppliers).toEqual([hit])
    expect((await staffSearch(payload, `tan hung ${run}`)).suppliers).toEqual([hit])
  })

  it('dưới 2 ký tự thì rỗng; mỗi nhóm tối đa 5', async () => {
    expect(await staffSearch(payload, 'N')).toEqual(EMPTY)
    expect(await staffSearch(payload, '  N  ')).toEqual(EMPTY)
    expect(await staffSearch(payload, '')).toEqual(EMPTY)
    const many = await staffSearch(payload, 'NM')
    expect(many.vouchers.length).toBeLessThanOrEqual(5)
    expect(many.orders.length).toBeLessThanOrEqual(5)
    expect(many.suppliers.length).toBeLessThanOrEqual(5)
  })

  it('chuỗi 500 ký tự, ký tự điều khiển, ký tự đặc biệt của LIKE: không lỗi', async () => {
    const long = await staffSearch(payload, `${voucher.code}${'x'.repeat(500)}`)
    expect(long).toEqual(EMPTY)
    // Cắt còn 60 ký tự: 60 ký tự đầu là số phiếu + "x" thì vẫn không khớp gì, nhưng không lỗi.
    await expect(staffSearch(payload, 'NM\u0000-26\u001f')).resolves.toBeTruthy()
    await expect(staffSearch(payload, '%_\\\'"')).resolves.toBeTruthy()
    // % và _ là chữ thường, không phải ký tự đại diện: "N_-26" không khớp "NM-26…", "%%" không khớp mọi phiếu.
    expect((await staffSearch(payload, voucher.code!.replace('M', '_'))).vouchers).toEqual([])
    expect((await staffSearch(payload, '%%')).vouchers).toEqual([])
    expect(escapeLike('a%b_c\\d')).toBe('a\\%b\\_c\\\\d')
    const res = await callSearch('ab'.repeat(250))
    expect(res.status).toBe(200)
    expect(res.body).toEqual(EMPTY)
  })

  it('endpoint: trả StaffSearch, no-store; q thiếu hoặc lạ thì rỗng', async () => {
    const res = await callSearch(voucher.code)
    expect(res.status).toBe(200)
    expect(res.cache).toBe('no-store')
    expect(res.body.vouchers).toEqual([
      { id: voucher.id, code: voucher.code, type: 'purchase', status: 'posted' },
    ])
    expect((await callSearch(undefined)).body).toEqual(EMPTY)
    expect((await callSearch({ a: 1 })).body).toEqual(EMPTY)
    expect((await callSearch([voucher.code, 'x'])).body.vouchers).toHaveLength(1)
  })

  it('chưa đăng nhập: 401, không lộ gì', async () => {
    const res = await callSearch(voucher.code, null)
    expect(res.status).toBe(401)
    expect(res.body).toEqual({ error: 'unauthorized' })
    expect(res.cache).toBe('no-store')
  })
})
