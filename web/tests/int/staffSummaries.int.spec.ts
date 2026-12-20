import { sql } from '@payloadcms/db-postgres/drizzle'
import { getPayload, type Payload, type PayloadRequest } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { staffProductStockEndpoint } from '@/endpoints/staff/productStock'
import { staffSupplierSummaryEndpoint } from '@/endpoints/staff/supplierSummary'
import { dbOf } from '@/lib/inventory/ledger'
import { vnDay } from '@/lib/inventory/voucherTypes'
import { loadProductStock, type ProductStock } from '@/lib/staff/productStock'
import { loadSupplierSummary, type SupplierSummary } from '@/lib/staff/supplierSummary'
import { dayOnly, newProduct, postPurchase, vnDayAgo, type StaffUser } from '../helpers/inventory'

let payload: Payload
let user: StaffUser
const run = Date.now().toString(36)

const reqOf = (extra: Record<string, unknown>) => ({ payload, context: { skipRevalidate: true }, ...extra }) as unknown as PayloadRequest

async function callSupplier(id: string, who: StaffUser | null = user) {
  const res = await staffSupplierSummaryEndpoint.handler(reqOf({ user: who, routeParams: { id } }))
  return { status: res.status, cache: res.headers.get('Cache-Control'), body: (await res.json()) as SupplierSummary & { error?: string } }
}

async function callProduct(id: string, who: StaffUser | null = user) {
  const res = await staffProductStockEndpoint.handler(reqOf({ user: who, routeParams: { id } }))
  return { status: res.status, cache: res.headers.get('Cache-Control'), body: (await res.json()) as ProductStock & { error?: string } }
}

const newOrder = (productId: number, qty: number) =>
  payload.create({
    collection: 'orders',
    data: { source: 'store', customerName: 'Khách T13', payment: 'cod', lines: [{ product: productId, nameSnapshot: 'x', unitPrice: 300_000, qty }] } as never,
    overrideAccess: true,
  })
const setStatus = (id: number, status: 'confirmed' | 'cancelled') => payload.update({ collection: 'orders', id, data: { status }, overrideAccess: true })

/** Ngày Việt Nam cuối tháng trước (luôn ở tháng liền trước tháng này). */
function lastMonthDay(): string {
  const today = vnDayAgo(0)
  const firstOfMonth = new Date(`${today.slice(0, 8)}01T12:00:00+07:00`)
  return vnDay(new Date(firstOfMonth.getTime() - 86400_000))
}

describe('khối Mua hàng (nhà cung cấp) và Tồn kho (sản phẩm)', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    await payload.updateGlobal({ slug: 'site-settings', data: { lockedThrough: null }, overrideAccess: true })
    const u = await payload.create({ collection: 'users', data: { email: `t13-${run}@test.local`, password: 'Passw0rd!x', name: 'Kế toán T13' } })
    user = { id: u.id, collection: 'users' }
  })
  afterAll(async () => {
    await payload.updateGlobal({ slug: 'site-settings', data: { lockedThrough: null }, overrideAccess: true })
  })

  describe('loadSupplierSummary và GET /api/staff/suppliers/:id/summary', () => {
    it('2 phiếu NM đã ghi sổ (tháng này 5 triệu, tháng trước 3 triệu) và 1 phiếu nháp', async () => {
      const supplier = (await payload.create({ collection: 'suppliers', data: { name: `Tấn Hưng ${run}` }, overrideAccess: true })).id
      const a = await newProduct(payload)
      const b = await newProduct(payload)
      const prev = lastMonthDay()
      const older = await postPurchase(payload, user, [{ product: b.id, qty: 2, unitCost: 1_500_000, vatRate: 0 }], prev, { supplier })
      const latest = await postPurchase(payload, user, [{ product: a.id, qty: 10, unitCost: 500_000, vatRate: 0 }], vnDayAgo(0), { supplier })
      // Nháp: không tính tiền, không vào danh sách, không đẩy b lên đầu "mua nhiều nhất".
      const draft = await payload.create({
        collection: 'inventory-vouchers',
        data: { type: 'purchase', supplier, docDate: dayOnly(vnDayAgo(0)), lines: [{ product: b.id, qty: 100, unitCost: 1_000, vatRate: 0 }] } as never,
        user,
        overrideAccess: false,
      })

      const s = await loadSupplierSummary(payload, supplier, new Date())
      expect(s).not.toBeNull()
      expect(s?.purchasedMonth).toBe(5_000_000)
      // Tháng trước cùng năm thì cộng vào năm (tháng 1 thì tháng trước thuộc năm cũ).
      expect(s?.purchasedYear).toBe(prev.slice(0, 4) === vnDayAgo(0).slice(0, 4) ? 8_000_000 : 5_000_000)
      expect(s?.voucherCount).toBe(2)
      expect(s?.lastPurchaseAt).toBe(vnDayAgo(0))
      expect(s?.recent.map((r) => r.id)).toEqual([latest.id, older.id])
      expect(s?.recent.some((r) => r.id === draft.id)).toBe(false)
      expect(s?.recent[0]).toMatchObject({ code: latest.code, type: 'purchase', status: 'posted', docDate: vnDayAgo(0), party: `Tấn Hưng ${run}`, lineCount: 1, total: 5_000_000 })
      expect(s?.topProducts[0]).toEqual({ id: a.id, sku: a.sku, name: a.name, qty: 10, amount: 5_000_000 })
      expect(s?.topProducts[1]).toMatchObject({ id: b.id, qty: 2, amount: 3_000_000 })

      const res = await callSupplier(String(supplier))
      expect(res.status).toBe(200)
      expect(res.cache).toBe('no-store')
      expect(res.body.voucherCount).toBe(2)
    })

    it('ranh giới năm giờ Việt Nam: 31/12 23:30 còn tính, 01/01 00:30 (17:30Z) sang năm mới là 0', async () => {
      const supplier = (await payload.create({ collection: 'suppliers', data: { name: `NCC giao năm ${run}` }, overrideAccess: true })).id
      const p = await newProduct(payload)
      await postPurchase(payload, user, [{ product: p.id, qty: 2, unitCost: 700_000, vatRate: 0 }], '2026-12-20', { supplier })

      const lastNight = await loadSupplierSummary(payload, supplier, new Date('2026-12-31T16:30:00Z'))
      expect(lastNight).toMatchObject({ purchasedMonth: 1_400_000, purchasedYear: 1_400_000, voucherCount: 1, lastPurchaseAt: '2026-12-20' })
      const newYear = await loadSupplierSummary(payload, supplier, new Date('2026-12-31T17:30:00Z'))
      expect(newYear).toMatchObject({ purchasedMonth: 0, purchasedYear: 0, voucherCount: 1 })
    })

    it('tiền tháng / năm chỉ tính phiếu có ngày chứng từ đến hết hôm nay của `now`', async () => {
      const supplier = (await payload.create({ collection: 'suppliers', data: { name: `NCC hôm qua ${run}` }, overrideAccess: true })).id
      const p = await newProduct(payload)
      await postPurchase(payload, user, [{ product: p.id, qty: 1, unitCost: 900_000, vatRate: 0 }], vnDayAgo(0), { supplier })
      // `now` là hôm qua: phiếu hôm nay nằm sau ngày `now`, không vào tổng tháng / năm.
      const s = await loadSupplierSummary(payload, supplier, new Date(Date.now() - 86400_000))
      expect(s).toMatchObject({ purchasedMonth: 0, purchasedYear: 0 })
    })

    it('nhà cung cấp chưa có phiếu: số 0, danh sách rỗng', async () => {
      const supplier = (await payload.create({ collection: 'suppliers', data: { name: `NCC trống ${run}` }, overrideAccess: true })).id
      expect(await loadSupplierSummary(payload, supplier, new Date())).toEqual({
        purchasedMonth: 0,
        purchasedYear: 0,
        voucherCount: 0,
        lastPurchaseAt: null,
        recent: [],
        topProducts: [],
      })
    })

    it('nhà cung cấp lạ → null → 404; id sai dạng → 400; chưa đăng nhập → 401', async () => {
      expect(await loadSupplierSummary(payload, 999_999_999, new Date())).toBeNull()
      const missing = await callSupplier('999999999')
      expect(missing.status).toBe(404)
      expect(missing.cache).toBe('no-store')
      expect(missing.body.error).toBeTruthy()
      expect((await callSupplier('abc')).status).toBe(400)
      expect((await callSupplier('1234567890')).status).toBe(400)
      const anon = await callSupplier('1', null)
      expect(anon.status).toBe(401)
      expect(anon.body).toEqual({ error: 'unauthorized' })
    })
  })

  describe('loadProductStock và GET /api/staff/products/:id/stock', () => {
    it('sold30 bỏ dòng ngoài 30 ngày và trừ hoàn kho; daysLeft; recent là 10 dòng mới nhất', async () => {
      const p = await newProduct(payload)
      const first = await postPurchase(payload, user, [{ product: p.id, qty: 40, unitCost: 100_000 }], vnDayAgo(40))
      // Bán 5 rồi đẩy dòng bán ra ngoài cửa sổ 30 ngày.
      const old = await newOrder(p.id, 5)
      await setStatus(old.id, 'confirmed')
      const db = await dbOf({ payload })
      await db.execute(sql`UPDATE stock_movements SET occurred_at = now() - interval '31 days' WHERE order_id = ${old.id}`)
      // Bán 3 (giữ), bán 2 rồi hủy đơn (hoàn kho +2): bán thật trong 30 ngày là 3.
      const sold = await newOrder(p.id, 3)
      await setStatus(sold.id, 'confirmed')
      const undone = await newOrder(p.id, 2)
      await setStatus(undone.id, 'confirmed')
      await setStatus(undone.id, 'cancelled')
      for (let i = 0; i < 7; i++) await postPurchase(payload, user, [{ product: p.id, qty: 1, unitCost: 100_000 }])

      const s = await loadProductStock(payload, p.id, new Date())
      expect(s).not.toBeNull()
      expect(s?.stockQty).toBe(40 - 5 - 3 - 2 + 2 + 7)
      expect(s?.avgCost).toBe(100_000)
      expect(s?.stockValue).toBe(39 * 100_000)
      expect(s?.sold30).toBe(3)
      expect(s?.daysLeft).toBe(Math.floor(39 / (3 / 30)))

      const all = await db.execute(sql`SELECT id FROM stock_movements WHERE product_id = ${p.id} ORDER BY occurred_at DESC, id DESC`)
      expect(all.rows).toHaveLength(12)
      expect(s?.recent.map((r) => r.id)).toEqual(all.rows.slice(0, 10).map((r) => Number(r.id)))
      const oldMove = all.rows.slice(10).map((r) => Number(r.id))
      expect(s?.recent.some((r) => oldMove.includes(r.id))).toBe(false)
      expect(s?.recent.some((r) => r.docCode === first.code)).toBe(false)

      const sale = s?.recent.find((r) => r.reason === 'sale' && r.docCode === sold.code)
      expect(sale).toMatchObject({ docCode: sold.code, docHref: `/admin/collections/orders/${sold.id}`, reasonLabel: 'Bán hàng', qtyChange: -3, cancelled: false })
      const restore = s?.recent.find((r) => r.reason === 'cancel_restore')
      expect(restore).toMatchObject({ docCode: undone.code, qtyChange: 2, reasonLabel: 'Hoàn kho (hủy đơn)' })
      const purchase = s?.recent.find((r) => r.reason === 'purchase')
      expect(purchase?.docHref).toMatch(/^\/admin\/kho\/phieu\/\d+$/)
      expect(purchase).toMatchObject({ reasonLabel: 'Nhập mua', qtyChange: 1, unitCost: 100_000, user: 'Kế toán T13' })
      expect(purchase?.docCode).toMatch(/^NM-/)

      const res = await callProduct(String(p.id))
      expect(res.status).toBe(200)
      expect(res.cache).toBe('no-store')
      expect(res.body).toMatchObject({ stockQty: 39, sold30: 3, daysLeft: 390 })
      expect(res.body.recent).toHaveLength(10)
    })

    it('mã chưa có dòng sổ và chưa bán: tồn 0, đủ bán 0, recent rỗng', async () => {
      const p = await newProduct(payload)
      expect(await loadProductStock(payload, p.id, new Date())).toEqual({ stockQty: 0, avgCost: 0, stockValue: 0, sold30: 0, daysLeft: 0, recent: [] })
    })

    it('có tồn mà không bán trong 30 ngày: đủ bán null', async () => {
      const p = await newProduct(payload)
      await postPurchase(payload, user, [{ product: p.id, qty: 4, unitCost: 10_000 }])
      expect(await loadProductStock(payload, p.id, new Date())).toMatchObject({ stockQty: 4, sold30: 0, daysLeft: null })
    })

    it('sản phẩm lạ → null → 404; id sai dạng → 400; chưa đăng nhập → 401 không lộ giá vốn', async () => {
      expect(await loadProductStock(payload, 999_999_999, new Date())).toBeNull()
      const missing = await callProduct('999999999')
      expect(missing.status).toBe(404)
      expect(missing.body.error).toBeTruthy()
      expect((await callProduct('-1')).status).toBe(400)
      const anon = await callProduct('1', null)
      expect(anon.status).toBe(401)
      expect(anon.cache).toBe('no-store')
      expect(anon.body).toEqual({ error: 'unauthorized' })
    })
  })
})
