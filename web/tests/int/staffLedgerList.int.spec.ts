import ExcelJS from 'exceljs'
import { createLocalReq, getPayload, type Payload, type PayloadRequest } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { exportLedgerResponse, staffExportLedgerEndpoint } from '@/endpoints/staff/exportLedger'
import { recordMovements } from '@/lib/inventory/ledger'
import { inTransaction } from '@/lib/inventory/tx'
import { cancelVoucher } from '@/lib/inventory/vouchers'
import { loadLedgerList, type LedgerListQuery } from '@/lib/staff/ledgerList'
import type { InventoryVoucher, User } from '@/payload-types'
import { newProduct, postPurchase, vnDayAgo, type StaffUser } from '../helpers/inventory'

let payload: Payload
let user: StaffUser
const run = Date.now().toString(36)
const USER_NAME = `Sổ kho ${run}`

const reqOf = (extra: Record<string, unknown>) => ({ payload, context: { skipRevalidate: true }, ...extra }) as unknown as PayloadRequest
const staffReq = () => createLocalReq({ user: user as User & { collection: 'users' }, context: { skipRevalidate: true } }, payload)

let a: number
let b: number
let c: number
let v1: InventoryVoucher
let v2: InventoryVoucher
let order: { id: number; code: string }

/** Kỳ ba ngày gần đây, chưa lọc gì khác. */
const query = (over: Partial<LedgerListQuery> = {}): LedgerListQuery => ({
  from: vnDayAgo(3),
  to: vnDayAgo(0),
  showCancelled: false,
  page: 1,
  pageSize: 50,
  ...over,
})

describe('loadLedgerList và GET /api/staff/export/so-kho', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    await payload.updateGlobal({ slug: 'site-settings', data: { lockedThrough: null }, overrideAccess: true })
    const u = await payload.create({ collection: 'users', data: { email: `sk-${run}@test.local`, password: 'Passw0rd!x', name: USER_NAME } })
    user = { id: u.id, collection: 'users' }
    a = (await newProduct(payload, { sku: `SK${run}-A`, name: `Sổ kho ${run} A` })).id
    b = (await newProduct(payload, { sku: `SK${run}-B`, name: `Sổ kho ${run} B` })).id

    // Nhập mua → nhập mua lần hai → bán 3 chiếc A → hủy phiếu nhập lần hai.
    v1 = await postPurchase(payload, user, [
      { product: a, qty: 10, unitCost: 100_000 },
      { product: b, qty: 3, unitCost: 50_000 },
    ], vnDayAgo(2))
    v2 = await postPurchase(payload, user, [{ product: a, qty: 5, unitCost: 120_000 }], vnDayAgo(1))
    const o = await payload.create({
      collection: 'orders',
      data: { source: 'store', customerName: 'Khách sổ kho', payment: 'cod', lines: [{ product: a, nameSnapshot: 'x', unitPrice: 300_000, qty: 3 }] } as never,
      overrideAccess: true,
    })
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'confirmed' } as never, overrideAccess: true })
    order = { id: o.id, code: o.code as string }
    await cancelVoucher(await staffReq(), v2.id, 'Nhập nhầm')

    // Dòng không có chứng từ: điều chỉnh tay (như dòng "Đối chiếu khi chuyển đổi" của migration kho).
    c = (await newProduct(payload, { sku: `SK${run}-C`, name: `Sổ kho ${run} C` })).id
    await inTransaction(await staffReq(), (tx) => recordMovements(tx, [{ product: c, kind: 'manual_adjust', qtyChange: 2, occurredAt: new Date().toISOString(), note: 'Đối chiếu' }]))
  })

  it('mặc định không có dòng đã hủy; mới nhất trước; dẫn tới đơn và phiếu', async () => {
    const { rows, total } = await loadLedgerList(payload, query({ productId: a }))
    expect(total).toBe(2)
    expect(rows.map((r) => r.cancelled)).toEqual([false, false])
    const [sale, purchase] = rows
    expect(sale).toMatchObject({ reason: 'sale', reasonLabel: 'Bán hàng', qtyChange: -3, docCode: order.code, docHref: `/admin/collections/orders/${order.id}`, productId: a, sku: `SK${run}-A` })
    expect(purchase).toMatchObject({ reason: 'purchase', reasonLabel: 'Nhập mua', qtyChange: 10, unitCost: 100_000, valueChange: 1_000_000, docCode: v1.code, docHref: `/admin/kho/phieu/${v1.id}`, user: USER_NAME })
    expect(sale.occurredAt > purchase.occurredAt).toBe(true)
  })

  it('tồn sau của dòng mới nhất bằng tồn của sản phẩm', async () => {
    const { rows } = await loadLedgerList(payload, query({ productId: a }))
    const p = await payload.findByID({ collection: 'products', id: a, depth: 0, overrideAccess: true })
    expect(p.stockQty).toBe(7)
    expect(rows[0].qtyAfter).toBe(p.stockQty)
  })

  it('hiện dòng đã hủy: có cả dòng gốc và dòng đảo của phiếu đã hủy', async () => {
    const { rows, total } = await loadLedgerList(payload, query({ productId: a, showCancelled: true }))
    expect(total).toBe(4)
    const voided = rows.filter((r) => r.cancelled)
    expect(voided).toHaveLength(2)
    expect(voided.every((r) => r.docCode === v2.code && r.docHref === `/admin/kho/phieu/${v2.id}`)).toBe(true)
    expect(voided.map((r) => r.qtyChange).sort((x, y) => x - y)).toEqual([-5, 5])
    // Thứ tự: thời điểm giảm dần rồi id giảm dần.
    for (let i = 1; i < rows.length; i++) {
      const prev = rows[i - 1]
      const cur = rows[i]
      expect(prev.occurredAt > cur.occurredAt || (prev.occurredAt === cur.occurredAt && prev.id > cur.id)).toBe(true)
    }
  })

  it('lọc theo sản phẩm', async () => {
    const { rows } = await loadLedgerList(payload, query({ productId: b, showCancelled: true }))
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ productId: b, qtyChange: 3, docCode: v1.code })
  })

  it('dòng không có chứng từ: docCode rỗng, docHref null', async () => {
    const { rows } = await loadLedgerList(payload, query({ productId: c }))
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ reason: 'manual_adjust', reasonLabel: 'Điều chỉnh tay', docCode: '', docHref: null, qtyChange: 2, qtyAfter: 2, note: 'Đối chiếu' })
  })

  it('lọc theo lý do', async () => {
    expect((await loadLedgerList(payload, query({ productId: a, reason: 'purchase' }))).rows.map((r) => r.docCode)).toEqual([v1.code])
    expect((await loadLedgerList(payload, query({ productId: a, reason: 'purchase', showCancelled: true }))).total).toBe(3)
    expect((await loadLedgerList(payload, query({ productId: a, reason: 'sale' }))).rows.map((r) => r.qtyChange)).toEqual([-3])
  })

  it('lọc theo chứng từ: số phiếu và mã đơn, không phân biệt hoa thường', async () => {
    const byVoucher = await loadLedgerList(payload, query({ code: v1.code! }))
    expect(byVoucher.rows.map((r) => r.productId).sort()).toEqual([a, b].sort())
    expect((await loadLedgerList(payload, query({ code: v1.code!.toLowerCase() }))).total).toBe(2)
    const byOrder = await loadLedgerList(payload, query({ code: order.code }))
    expect(byOrder.rows).toHaveLength(1)
    expect(byOrder.rows[0]).toMatchObject({ productId: a, reason: 'sale' })
    // Ký tự đại diện của LIKE được hiểu là chữ thường.
    expect((await loadLedgerList(payload, query({ code: `${v1.code}%` }))).total).toBe(0)
    // Phiếu đã hủy chỉ hiện khi bật dòng đã hủy.
    expect((await loadLedgerList(payload, query({ code: v2.code! }))).total).toBe(0)
    expect((await loadLedgerList(payload, query({ code: v2.code!, showCancelled: true }))).total).toBe(2)
  })

  it('ngoài kỳ thì không có dòng; phân trang', async () => {
    expect((await loadLedgerList(payload, query({ productId: a, from: vnDayAgo(30), to: vnDayAgo(10) }))).total).toBe(0)
    const p2 = await loadLedgerList(payload, query({ productId: a, pageSize: 1, page: 2 }))
    expect(p2.total).toBe(2)
    expect(p2.rows.map((r) => r.reason)).toEqual(['purchase'])
    // Trang ngoài khoảng trả trang cuối.
    expect((await loadLedgerList(payload, query({ productId: a, pageSize: 1, page: 40 }))).rows.map((r) => r.reason)).toEqual(['purchase'])
  })

  describe('xuất Excel', () => {
    const call = (q: Record<string, unknown>, who: StaffUser | null = user) => staffExportLedgerEndpoint.handler(reqOf({ user: who, query: q }))
    const range = () => ({ from: vnDayAgo(3), to: vnDayAgo(0) })

    it('chưa đăng nhập: 401, không có file', async () => {
      const res = await call(range(), null)
      expect(res.status).toBe(401)
      expect(res.headers.get('Cache-Control')).toBe('no-store')
      expect(await res.json()).toEqual({ error: 'unauthorized' })
    })

    it('đúng các dòng khớp lọc, cột số là số', async () => {
      const res = await call({ ...range(), product: String(a), cancelled: '1' })
      expect(res.status).toBe(200)
      expect(res.headers.get('Content-Type')).toContain('spreadsheetml.sheet')
      expect(res.headers.get('Content-Disposition')).toMatch(/attachment; filename="so-kho_\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.xlsx"/)
      expect(res.headers.get('Cache-Control')).toBe('no-store')
      const wb = new ExcelJS.Workbook()
      await wb.xlsx.load((await res.arrayBuffer()) as ArrayBuffer)
      const ws = wb.worksheets[0]
      const headers = (ws.getRow(4).values as unknown[]).slice(1)
      const change = headers.indexOf('Số lượng đổi') + 1
      const doc = headers.indexOf('Chứng từ') + 1
      const state = headers.indexOf('Trạng thái') + 1
      expect(change).toBeGreaterThan(0)
      // 4 dòng đầu, 4 dòng sổ (2 đã hủy).
      expect(ws.rowCount).toBe(4 + 4)
      const data = [5, 6, 7, 8].map((n) => ws.getRow(n))
      for (const r of data) expect(typeof r.getCell(change).value).toBe('number')
      expect(data[0].getCell(doc).value).toBe(order.code)
      expect(data.filter((r) => r.getCell(state).value === 'Đã hủy')).toHaveLength(2)
    })

    it('quá ngưỡng: 413 too_large, không dựng file (ngưỡng hạ xuống 1 để giả lập 20.000)', async () => {
      const res = await exportLedgerResponse(reqOf({ user, query: { ...range(), code: v1.code } }), 1)
      expect(res.status).toBe(413)
      const body = await res.json()
      expect(body.error).toBe('too_large')
      expect(body.message).toMatch(/2 dòng/)
      // Đúng ngưỡng thì vẫn tải được.
      expect((await exportLedgerResponse(reqOf({ user, query: { ...range(), code: v1.code } }), 2)).status).toBe(200)
    })

    it('tham số sai: 400', async () => {
      const bad = await call({ from: '0000-01-01', to: '0000-01-02' })
      expect(bad.status).toBe(400)
      // Cùng dạng với các endpoint quản trị khác: { error: '<câu tiếng Việt>' }.
      const body = (await bad.json()) as Record<string, unknown>
      expect(Object.keys(body)).toEqual(['error'])
      expect(body.error).not.toBe('bad_request')
      expect((await call({ ...range(), product: 'abc' })).status).toBe(400)
    })
  })
})
