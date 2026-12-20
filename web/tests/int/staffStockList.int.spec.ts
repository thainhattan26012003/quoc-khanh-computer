import ExcelJS from 'exceljs'
import { createLocalReq, getPayload, type Payload, type PayloadRequest } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { staffExportStockEndpoint } from '@/endpoints/staff/exportStock'
import { postVoucher } from '@/lib/inventory/vouchers'
import { vnDay } from '@/lib/inventory/voucherTypes'
import { loadStockList, parseStockQuery, type StockQuery } from '@/lib/staff/stockList'
import { loadTodo } from '@/lib/staff/todo'
import type { User } from '@/payload-types'
import { dayOnly, newProduct, postPurchase, vnDayAgo, type StaffUser } from '../helpers/inventory'

let payload: Payload
let user: StaffUser
const run = Date.now().toString(36)
// Mọi mã của bộ test này có SKU và tên bắt đầu bằng tiền tố riêng: CSDL kiểm thử dùng chung, lọc bằng `q`.
const PREFIX = `TK${run}`

const reqOf = (extra: Record<string, unknown>) => ({ payload, context: { skipRevalidate: true }, ...extra }) as unknown as PayloadRequest
const staffReq = () => createLocalReq({ user: user as User & { collection: 'users' }, context: { skipRevalidate: true } }, payload)
const query = (over: Partial<StockQuery> = {}): StockQuery => ({ ...parseStockQuery({}), q: PREFIX, ...over })

async function writeOff(productId: number, qty: number, day: string) {
  const v = await payload.create({
    collection: 'inventory-vouchers',
    data: { type: 'write_off', status: 'draft', reason: 'Vỡ', docDate: dayOnly(day), lines: [{ product: productId, qty }] } as never,
    user,
    overrideAccess: false,
  })
  await postVoucher(await staffReq(), v.id)
}

const setStatus = (id: number, status: string) => payload.update({ collection: 'orders', id, data: { status } as never, overrideAccess: true })
const order = (productId: number, qty: number) =>
  payload.create({
    collection: 'orders',
    data: { source: 'store', customerName: 'Khách tồn kho', payment: 'cod', lines: [{ product: productId, nameSnapshot: 'x', unitPrice: 300_000, qty }] } as never,
    overrideAccess: true,
  })

let ids: { ok: number; low: number; out: number; noCost: number; slow: number }

describe('loadStockList và GET /api/staff/export/ton-kho', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    await payload.updateGlobal({ slug: 'site-settings', data: { lockedThrough: null }, overrideAccess: true })
    const u = await payload.create({ collection: 'users', data: { email: `tk-${run}@test.local`, password: 'Passw0rd!x', name: 'TK' } })
    user = { id: u.id, collection: 'users' }

    const mk = (n: number, name: string) => newProduct(payload, { sku: `${PREFIX}-${n}`, name: `${PREFIX} ${name}`, price: 300_000 })
    const [ok, low, out, noCost, slow] = await Promise.all([
      mk(1, 'Đủ hàng'),
      mk(2, 'Sắp hết'),
      mk(3, 'Hết hàng'),
      mk(4, 'Chưa giá vốn'),
      mk(5, 'Tồn lâu'),
    ])
    ids = { ok: ok.id, low: low.id, out: out.id, noCost: noCost.id, slow: slow.id }

    // 1. Đủ hàng: nhập 10, bán 4 (hai đơn), một đơn 1 chiếc bị hủy → bán ròng 3, còn 7.
    await postPurchase(payload, user, [{ product: ok.id, qty: 10, unitCost: 100_000 }], vnDayAgo(2))
    await setStatus((await order(ok.id, 3)).id, 'confirmed')
    const cancelled = await order(ok.id, 1)
    await setStatus(cancelled.id, 'confirmed')
    await setStatus(cancelled.id, 'cancelled')
    // 2. Sắp hết: tồn 2, ngưỡng mặc định 3.
    await postPurchase(payload, user, [{ product: low.id, qty: 2, unitCost: 50_000 }])
    // 3. Hết hàng: nhập 1, xuất hủy 1.
    await postPurchase(payload, user, [{ product: out.id, qty: 1, unitCost: 70_000 }])
    await writeOff(out.id, 1, vnDayAgo(0))
    // 4. Có tồn mà giá vốn 0.
    await postPurchase(payload, user, [{ product: noCost.id, qty: 5, unitCost: 0 }])
    // 5. Tồn lâu: nhập 130 ngày trước, lần xuất cuối 120 ngày trước, còn 4.
    await postPurchase(payload, user, [{ product: slow.id, qty: 5, unitCost: 200_000 }], vnDayAgo(130))
    await writeOff(slow.id, 1, vnDayAgo(120))
  })

  it('đếm đúng từng bộ lọc trong phạm vi tìm', async () => {
    const page = await loadStockList(payload, query(), new Date())
    expect(page.total).toBe(5)
    expect(page.counts).toEqual({ all: 5, low: 1, out: 1, negative: 0, slow: 1, 'no-cost': 1 })
    const byId = new Map(page.rows.map((r) => [r.id, r]))
    expect(byId.get(ids.ok)).toMatchObject({ stockQty: 7, status: 'ok', slow: false, costMissing: false })
    expect(byId.get(ids.low)).toMatchObject({ stockQty: 2, threshold: 3, status: 'low' })
    expect(byId.get(ids.out)).toMatchObject({ stockQty: 0, status: 'out', daysLeft: 0 })
    expect(byId.get(ids.noCost)).toMatchObject({ stockQty: 5, avgCost: 0, costMissing: true, slow: false })
    expect(byId.get(ids.slow)).toMatchObject({ stockQty: 4, status: 'ok', slow: true, sold30: 0, daysLeft: null })
    expect(vnDay(byId.get(ids.slow)!.lastOutAt!)).toBe(vnDayAgo(120))
  })

  it('bán 30 ngày là số bán trừ số hoàn; đủ bán tính từ đó', async () => {
    const r = (await loadStockList(payload, query({ q: `${PREFIX}-1` }), new Date())).rows
    expect(r).toHaveLength(1)
    expect(r[0].sold30).toBe(3)
    // 7 ÷ (3 ÷ 30) = 70 ngày.
    expect(r[0].daysLeft).toBe(70)
    expect(r[0].lastOutAt).not.toBeNull()
    expect(r[0].lastInAt).not.toBeNull()
  })

  it('mỗi bộ lọc chỉ ra đúng mã của nó', async () => {
    const only = async (filter: StockQuery['filter']) => (await loadStockList(payload, query({ filter }), new Date())).rows.map((r) => r.id)
    expect(await only('slow')).toEqual([ids.slow])
    expect(await only('low')).toEqual([ids.low])
    expect(await only('out')).toEqual([ids.out])
    expect(await only('no-cost')).toEqual([ids.noCost])
    expect(await only('negative')).toEqual([])
  })

  it('tổng là của cả phạm vi, giá trị tồn bằng tổng giá trị từng mã', async () => {
    const page = await loadStockList(payload, query(), new Date())
    const sum = page.rows.reduce((s, r) => s + r.stockValue, 0)
    expect(page.totals).toEqual({ skus: 5, qty: 7 + 2 + 0 + 5 + 4, value: sum })
    expect(sum).toBe(7 * 100_000 + 2 * 50_000 + 4 * 200_000)
    // Đổi tab không đổi dòng tổng phía trên.
    expect((await loadStockList(payload, query({ filter: 'low' }), new Date())).totals).toEqual(page.totals)
  })

  it('tìm khớp cả SKU lẫn tên, không phân biệt hoa thường', async () => {
    expect((await loadStockList(payload, query({ q: `${PREFIX}-4` }), new Date())).rows.map((r) => r.id)).toEqual([ids.noCost])
    expect((await loadStockList(payload, query({ q: `${PREFIX.toLowerCase()} tồn LÂU` }), new Date())).rows.map((r) => r.id)).toEqual([ids.slow])
    // Ký tự đại diện của LIKE được hiểu là chữ thường.
    expect((await loadStockList(payload, query({ q: `${PREFIX}%` }), new Date())).total).toBe(0)
  })

  it('sắp theo giá trị tồn giảm dần, rồi theo SKU', async () => {
    const rows = (await loadStockList(payload, query({ sort: 'stockValue', dir: 'desc' }), new Date())).rows
    expect(rows.map((r) => r.id)).toEqual([ids.slow, ids.ok, ids.low, ids.out, ids.noCost])
    const asc = (await loadStockList(payload, query({ sort: 'daysLeft', dir: 'asc' }), new Date())).rows
    // Hết hàng 0 ngày trước, mã không bán (null) xuống cuối.
    expect(asc[0].id).toBe(ids.out)
    expect(asc.slice(-1)[0].daysLeft).toBeNull()
  })

  it('phân trang: trang ngoài khoảng trả trang cuối', async () => {
    const p2 = await loadStockList(payload, query({ pageSize: 2, page: 2 }), new Date())
    expect(p2.rows.map((r) => r.sku)).toEqual([`${PREFIX}-3`, `${PREFIX}-4`])
    expect(p2.total).toBe(5)
    const far = await loadStockList(payload, query({ pageSize: 2, page: 40 }), new Date())
    expect(far.rows.map((r) => r.sku)).toEqual([`${PREFIX}-5`])
  })

  it('không tìm: số trên tab khớp huy hiệu menu (cùng điều kiện với loadTodo)', async () => {
    const [page, todo] = await Promise.all([loadStockList(payload, parseStockQuery({}), new Date()), loadTodo(payload, new Date())])
    expect(page.counts.low).toBe(todo.lowStock)
    expect(page.counts.out).toBe(todo.outOfStock)
    expect(page.counts.negative).toBe(todo.negativeStock)
    expect(page.counts['no-cost']).toBe(todo.costMissing)
  })

  describe('xuất Excel', () => {
    const call = (q: Record<string, unknown>, who: StaffUser | null = user) => staffExportStockEndpoint.handler(reqOf({ user: who, query: q }))

    it('chưa đăng nhập: 401, không có file', async () => {
      const res = await call({ q: PREFIX }, null)
      expect(res.status).toBe(401)
      expect(res.headers.get('Cache-Control')).toBe('no-store')
      expect(await res.json()).toEqual({ error: 'unauthorized' })
    })

    it('mọi dòng khớp lọc, không phân trang; cột "Giá trị tồn" là số', async () => {
      const res = await call({ q: PREFIX, sort: 'stockValue', dir: 'desc', page: '9' })
      expect(res.status).toBe(200)
      expect(res.headers.get('Content-Type')).toContain('spreadsheetml.sheet')
      expect(res.headers.get('Content-Disposition')).toMatch(/attachment; filename="ton-kho_\d{4}-\d{2}-\d{2}\.xlsx"/)
      expect(res.headers.get('Cache-Control')).toBe('no-store')
      const wb = new ExcelJS.Workbook()
      await wb.xlsx.load((await res.arrayBuffer()) as ArrayBuffer)
      const ws = wb.worksheets[0]
      const headers = (ws.getRow(4).values as unknown[]).slice(1)
      const sku = headers.indexOf('SKU') + 1
      const value = headers.indexOf('Giá trị tồn') + 1
      // 4 dòng đầu, 5 mã, 1 dòng tổng.
      expect(ws.rowCount).toBe(4 + 5 + 1)
      const data = [5, 6, 7, 8, 9].map((n) => ws.getRow(n))
      expect(data.map((r) => r.getCell(sku).value)).toEqual([5, 1, 2, 3, 4].map((n) => `${PREFIX}-${n}`))
      for (const r of data) expect(typeof r.getCell(value).value).toBe('number')
      expect(data[0].getCell(value).value).toBe(800_000)
    })

    it('theo bộ lọc của tab', async () => {
      const res = await call({ q: PREFIX, filter: 'low' })
      const wb = new ExcelJS.Workbook()
      await wb.xlsx.load((await res.arrayBuffer()) as ArrayBuffer)
      expect(wb.worksheets[0].rowCount).toBe(4 + 1 + 1)
    })
  })
})
