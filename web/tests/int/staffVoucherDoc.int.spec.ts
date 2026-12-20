import { createLocalReq, getPayload, type Payload, type PayloadRequest } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { staffProductsIndexEndpoint } from '@/endpoints/staff/productsIndex'
import { staffVoucherPreviewEndpoint } from '@/endpoints/staff/voucherPreview'
import { cancelVoucher, postVoucher } from '@/lib/inventory/vouchers'
import { loadVoucherDoc } from '@/lib/staff/voucherDoc'
import type { ProductIndexItem } from '@/lib/staff/productIndex'
import type { VoucherPreview } from '@/lib/staff/voucherPreview'
import type { User } from '@/payload-types'
import { dayOnly, newProduct, postPurchase, vnDayAgo, type StaffUser } from '../helpers/inventory'

let payload: Payload
let user: StaffUser
let supplier: number
const run = Date.now().toString(36)

const reqOf = (extra: Record<string, unknown>) =>
  ({ payload, context: { skipRevalidate: true }, ...extra }) as unknown as PayloadRequest

const staffReq = () => createLocalReq({ user: user as User & { collection: 'users' }, context: { skipRevalidate: true } }, payload)

/** A draft made by staff through the access-checked Local API. `docDate` is a Vietnam day, default today. */
const draft = (data: Record<string, unknown> & { docDate?: string }) =>
  payload.create({
    collection: 'inventory-vouchers',
    data: { ...data, docDate: dayOnly(data.docDate ?? vnDayAgo(0)) } as never,
    user,
    overrideAccess: false,
  })

async function productsIndex(who: StaffUser | null) {
  const res = await staffProductsIndexEndpoint.handler(reqOf({ user: who }))
  return { status: res.status, cache: res.headers.get('Cache-Control'), body: (await res.json()) as { items: ProductIndexItem[] } & { error?: string } }
}

async function preview(id: string, who: StaffUser | null = user) {
  const res = await staffVoucherPreviewEndpoint.handler(reqOf({ user: who, routeParams: { id } }))
  return { status: res.status, cache: res.headers.get('Cache-Control'), body: (await res.json()) as VoucherPreview & { error?: string } }
}

describe('dữ liệu trình soạn phiếu: loadVoucherDoc, products-index, xem trước ghi sổ', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    const u = await payload.create({
      collection: 'users',
      data: { email: `t6-${run}@test.local`, password: 'Passw0rd!x', name: 'Kế toán T6' },
    })
    user = { id: u.id, collection: 'users' }
    supplier = (await payload.create({ collection: 'suppliers', data: { name: `Tấn Hưng ${run}` }, overrideAccess: true })).id
  })
  afterAll(async () => {
    await payload.updateGlobal({ slug: 'site-settings', data: { lockedThrough: null }, overrideAccess: true })
  })

  describe('loadVoucherDoc', () => {
    it('phiếu NM nháp: nhà cung cấp, hóa đơn, dòng có SKU, tồn và giá vốn hiện tại; ghi sổ xong có lịch sử và dòng sổ kho', async () => {
      const a = await newProduct(payload)
      const b = await newProduct(payload)
      await postPurchase(payload, user, [{ product: a.id, qty: 4, unitCost: 600_000 }], vnDayAgo(1))

      const v = await draft({
        type: 'purchase',
        supplier,
        invoiceSymbol: '1C26TTH',
        invoiceNo: '0001234',
        lines: [
          { product: a.id, qty: 10, unitCost: 620_000, vatRate: 8 },
          { product: b.id, qty: 2, unitCost: 100_000, vatRate: 10, note: 'hộp móp' },
        ],
      })

      const doc = await loadVoucherDoc(payload, v.id)
      expect(doc).toMatchObject({
        id: v.id,
        code: null,
        type: 'purchase',
        status: 'draft',
        docDate: vnDayAgo(0),
        supplier: { id: supplier, name: `Tấn Hưng ${run}` },
        invoiceSymbol: '1C26TTH',
        invoiceNo: '0001234',
        invoiceDate: null,
        sourceVoucher: null,
        order: null,
        reason: null,
        amount: 6_400_000,
        vatAmount: 496_000 + 20_000,
        total: 6_400_000 + 516_000,
        movements: [],
      })
      expect(doc?.lines).toEqual([
        { productId: a.id, sku: a.sku, name: a.name, qty: 10, unitCost: 620_000, vatRate: 8, note: null, stockQty: 4, avgCost: 600_000 },
        { productId: b.id, sku: b.sku, name: b.name, qty: 2, unitCost: 100_000, vatRate: 10, note: 'hộp móp', stockQty: 0, avgCost: 0 },
      ])
      expect(doc?.history.map((h) => [h.what, h.who])).toEqual([['created', 'Kế toán T6']])

      const { code } = await postVoucher(await staffReq(), v.id)
      const posted = await loadVoucherDoc(payload, v.id)
      expect(posted?.code).toBe(code)
      expect(posted?.status).toBe('posted')
      expect(posted?.history.map((h) => [h.what, h.who])).toEqual([
        ['created', 'Kế toán T6'],
        ['posted', 'Kế toán T6'],
      ])
      expect(posted?.lines[0]).toMatchObject({ stockQty: 14 })
      expect(posted?.movements).toHaveLength(2)
      for (const m of posted?.movements ?? []) {
        expect(m).toMatchObject({ docCode: code, docHref: `/admin/kho/phieu/${v.id}`, reason: 'purchase', reasonLabel: 'Nhập mua', cancelled: false, user: 'Kế toán T6' })
      }
      const ma = posted?.movements.find((m) => m.productId === a.id)
      expect(ma).toMatchObject({ sku: a.sku, name: a.name, qtyChange: 10, unitCost: 620_000, valueChange: 6_200_000, qtyAfter: 14 })
    })

    it('phiếu đã hủy: lịch sử có lý do hủy, dòng sổ kho gồm dòng gốc và dòng đảo, đều đã hủy', async () => {
      const a = await newProduct(payload)
      const v = await postPurchase(payload, user, [{ product: a.id, qty: 3, unitCost: 50_000 }])
      await cancelVoucher(await staffReq(), v.id, 'Nhập nhầm nhà cung cấp')

      const doc = await loadVoucherDoc(payload, v.id)
      expect(doc?.status).toBe('cancelled')
      expect(doc?.history.map((h) => h.what)).toEqual(['created', 'posted', 'cancelled'])
      expect(doc?.history[2]).toMatchObject({ who: 'Kế toán T6', note: 'Nhập nhầm nhà cung cấp' })
      expect(doc?.movements).toHaveLength(2)
      expect(doc?.movements.every((m) => m.cancelled)).toBe(true)
      expect(doc?.movements.map((m) => m.qtyChange).sort()).toEqual([-3, 3])
    })

    it('phiếu TL có phiếu nhập gốc; phiếu XH có lý do', async () => {
      const a = await newProduct(payload)
      const nm = await postPurchase(payload, user, [{ product: a.id, qty: 5, unitCost: 10_000 }])
      const tl = await draft({ type: 'purchase_return', supplier, sourceVoucher: nm.id, lines: [{ product: a.id, qty: 1, unitCost: 10_000 }] })
      expect((await loadVoucherDoc(payload, tl.id))?.sourceVoucher).toEqual({ id: nm.id, code: nm.code })

      const xh = await draft({ type: 'write_off', reason: 'Vỡ khi vận chuyển', lines: [{ product: a.id, qty: 1 }] })
      const doc = await loadVoucherDoc(payload, xh.id)
      expect(doc).toMatchObject({ reason: 'Vỡ khi vận chuyển', supplier: null })
      expect(doc?.lines[0]).toMatchObject({ qty: 1, unitCost: null, vatRate: null })
    })

    it('id không có → null', async () => {
      expect(await loadVoucherDoc(payload, 999_999_999)).toBeNull()
    })
  })

  describe('GET /api/staff/products-index', () => {
    it('chưa đăng nhập: 401, không lộ giá vốn', async () => {
      const res = await productsIndex(null)
      expect(res.status).toBe(401)
      expect(res.cache).toBe('no-store')
      expect(res.body).toEqual({ error: 'unauthorized' })
    })

    it('lastCost là đơn giá phiếu NM gần nhất chưa hủy; chưa nhập lần nào thì null', async () => {
      const a = await newProduct(payload, { vatRate: 8, price: 990_000 })
      const never = await newProduct(payload)
      await postPurchase(payload, user, [{ product: a.id, qty: 2, unitCost: 500_000 }], vnDayAgo(3))
      await postPurchase(payload, user, [{ product: a.id, qty: 2, unitCost: 615_000 }], vnDayAgo(1))
      const later = await postPurchase(payload, user, [{ product: a.id, qty: 1, unitCost: 700_000 }])
      await cancelVoucher(await staffReq(), later.id, 'Sai giá')

      const res = await productsIndex(user)
      expect(res.status).toBe(200)
      expect(res.cache).toBe('no-store')
      const byId = new Map(res.body.items.map((i) => [i.id, i]))
      expect(byId.get(a.id)).toEqual({
        id: a.id,
        sku: a.sku,
        name: a.name,
        stockQty: 4,
        avgCost: (2 * 500_000 + 2 * 615_000) / 4,
        vatRate: 8,
        lastCost: 615_000,
        price: 990_000,
      })
      expect(byId.get(never.id)).toMatchObject({ stockQty: 0, avgCost: 0, lastCost: null, vatRate: null, price: 100_000 })
      // Mỗi sản phẩm đúng một mục (nhiều lần nhập không nhân dòng), đủ mọi sản phẩm.
      const total = await payload.count({ collection: 'products', overrideAccess: true })
      expect(new Set(res.body.items.map((i) => i.id)).size).toBe(res.body.items.length)
      expect(res.body.items.length).toBe(total.totalDocs)
    })
  })

  describe('GET /api/staff/vouchers/:id/preview', () => {
    it('XH 5 chiếc khi tồn 3: vấn đề "Dòng 1: xuất 5, chỉ còn 3"', async () => {
      const a = await newProduct(payload)
      await postPurchase(payload, user, [{ product: a.id, qty: 3, unitCost: 20_000 }], vnDayAgo(1))
      const xh = await draft({ type: 'write_off', reason: 'Hỏng', lines: [{ product: a.id, qty: 5 }] })

      const res = await preview(String(xh.id))
      expect(res.status).toBe(200)
      expect(res.cache).toBe('no-store')
      expect(res.body.problems).toContain('Dòng 1: xuất 5, chỉ còn 3')
      expect(res.body.lines).toEqual([{ productId: a.id, sku: a.sku, name: a.name, before: 3, change: -5, after: -2, valueChange: -100_000 }])
      expect(res.body.totals).toEqual({ products: 1, qtyIn: 0, qtyOut: 5, valueChange: -100_000 })
    })

    it('KK đếm 7 khi tồn 10: before 10, change −3, after 7, giá trị theo giá vốn bình quân', async () => {
      const a = await newProduct(payload)
      await postPurchase(payload, user, [{ product: a.id, qty: 10, unitCost: 30_000 }], vnDayAgo(1))
      const kk = await draft({ type: 'stocktake', lines: [{ product: a.id, qty: 7 }] })

      const res = await preview(String(kk.id))
      expect(res.status).toBe(200)
      expect(res.body.problems).toEqual([])
      expect(res.body.backdated).toBe(false)
      expect(res.body.lines[0]).toMatchObject({ before: 10, change: -3, after: 7, valueChange: -90_000 })
      expect(res.body.totals).toEqual({ products: 1, qtyIn: 0, qtyOut: 3, valueChange: -90_000 })
    })

    it('NM: tồn tăng theo số lượng, giá trị theo đơn giá chưa VAT; KT: giá trị null', async () => {
      const a = await newProduct(payload)
      const b = await newProduct(payload)
      const nm = await draft({
        type: 'purchase',
        supplier,
        lines: [
          { product: a.id, qty: 10, unitCost: 620_000 },
          { product: b.id, qty: 14, unitCost: 1_000 },
        ],
      })
      const res = await preview(String(nm.id))
      expect(res.body.problems).toEqual([])
      expect(res.body.lines.map((l) => [l.before, l.change, l.after, l.valueChange])).toEqual([
        [0, 10, 10, 6_200_000],
        [0, 14, 14, 14_000],
      ])
      expect(res.body.totals).toEqual({ products: 2, qtyIn: 24, qtyOut: 0, valueChange: 6_214_000 })

      const order = await payload.create({
        collection: 'orders',
        data: { source: 'store', customerName: 'Khách T6', payment: 'cod', lines: [{ product: a.id, nameSnapshot: 'x', unitPrice: 300_000, qty: 1 }] } as never,
        overrideAccess: true,
      })
      const kt = await draft({ type: 'customer_return', order: order.id, lines: [{ product: b.id, qty: 2 }] })
      const ret = await preview(String(kt.id))
      expect(ret.body.problems).toEqual([])
      expect(ret.body.lines[0]).toMatchObject({ change: 2, valueChange: null })
      expect(ret.body.totals).toMatchObject({ qtyIn: 2, valueChange: null })
    })

    it('phiếu thiếu thông tin: vấn đề của voucherProblems', async () => {
      const a = await newProduct(payload)
      const nm = await draft({ type: 'purchase', lines: [{ product: a.id, qty: 1, unitCost: 5 }] })
      expect((await preview(String(nm.id))).body.problems).toEqual(['Thiếu nhà cung cấp'])
    })

    it('phiếu ngày hôm qua: backdated true', async () => {
      const a = await newProduct(payload)
      const dk = await draft({ type: 'opening', docDate: vnDayAgo(1), lines: [{ product: a.id, qty: 4, unitCost: 25_000 }] })
      const res = await preview(String(dk.id))
      expect(res.body.backdated).toBe(true)
      expect(res.body.problems).toEqual([])
      expect(res.body.lines[0]).toMatchObject({ before: 0, change: 4, after: 4, valueChange: 100_000 })
    })

    it('ngày chứng từ ≤ ngày khóa sổ: vấn đề khóa sổ', async () => {
      const a = await newProduct(payload)
      const dk = await draft({ type: 'opening', docDate: vnDayAgo(3), lines: [{ product: a.id, qty: 1, unitCost: 1_000 }] })
      await payload.updateGlobal({ slug: 'site-settings', data: { lockedThrough: dayOnly(vnDayAgo(2)) }, overrideAccess: true })
      try {
        const res = await preview(String(dk.id))
        expect(res.body.problems.some((p) => p.startsWith('Ngày chứng từ nằm trong kỳ đã khóa sổ'))).toBe(true)
      } finally {
        await payload.updateGlobal({ slug: 'site-settings', data: { lockedThrough: null }, overrideAccess: true })
      }
    })

    it('phiếu đã ghi sổ: vấn đề nói phiếu đã ghi sổ', async () => {
      const a = await newProduct(payload)
      const nm = await postPurchase(payload, user, [{ product: a.id, qty: 1, unitCost: 1_000 }])
      expect((await preview(String(nm.id))).body.problems).toContain('Phiếu đã ghi sổ')
    })

    it('id sai dạng → 400; id không có → 404; chưa đăng nhập → 401', async () => {
      expect((await preview('abc')).status).toBe(400)
      const missing = await preview('999999999')
      expect(missing.status).toBe(404)
      expect(missing.body.error).toEqual(expect.any(String))
      expect(missing.cache).toBe('no-store')
      const anon = await preview('1', null)
      expect(anon.status).toBe(401)
      expect(anon.body).toEqual({ error: 'unauthorized' })
    })
  })
})
