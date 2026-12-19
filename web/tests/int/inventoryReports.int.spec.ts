import ExcelJS from 'exceljs'
import { createLocalReq, getPayload, type Payload, type PayloadRequest } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { reportEndpoint } from '@/endpoints/reports'
import { loadLedger } from '@/lib/inventory/reportData'
import { missingCost, stockCard, stockSummary } from '@/lib/inventory/reports'
import { cancelVoucher, postVoucher } from '@/lib/inventory/vouchers'
import type { User } from '@/payload-types'
import { dayOnly, newProduct, postPurchase, vnDayAgo, type StaffUser } from '../helpers/inventory'

let payload: Payload
let user: StaffUser
const run = Date.now().toString(36)

const reqOf = (extra: Record<string, unknown>) => ({ payload, context: { skipRevalidate: true }, ...extra }) as unknown as PayloadRequest
const staffReq = () => createLocalReq({ user: user as User & { collection: 'users' }, context: { skipRevalidate: true } }, payload)

const newOrder = (productId: number, qty: number) =>
  payload.create({
    collection: 'orders',
    data: { source: 'store', customerName: 'Khách', payment: 'cod', lines: [{ product: productId, nameSnapshot: 'x', unitPrice: 300000, qty }] } as never,
    overrideAccess: true,
  })

async function writeOff(productId: number, qty: number) {
  const v = await payload.create({
    collection: 'inventory-vouchers',
    data: { type: 'write_off', status: 'draft', reason: 'Vỡ', docDate: dayOnly(vnDayAgo(0)), lines: [{ product: productId, qty }] } as never,
    user,
    overrideAccess: false,
  })
  await postVoucher(await staffReq(), v.id)
  return v
}

async function call(name: string, query: Record<string, unknown>, who: StaffUser | null = user) {
  return reportEndpoint.handler(reqOf({ user: who, routeParams: { name }, query }))
}

describe('inventory reports', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    const u = await payload.create({ collection: 'users', data: { email: `rp-${run}@test.local`, password: 'Passw0rd!x', name: 'RP' } })
    user = { id: u.id, collection: 'users' }
  })

  async function scenario() {
    const p = await newProduct(payload)
    await postPurchase(payload, user, [{ product: p.id, qty: 10, unitCost: 100000 }], vnDayAgo(10))
    await postPurchase(payload, user, [{ product: p.id, qty: 5, unitCost: 130000 }])
    const o = await newOrder(p.id, 3)
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'confirmed' }, overrideAccess: true })
    const xh = await writeOff(p.id, 1)
    return { p, xh, order: o }
  }
  const period = { from: vnDayAgo(5), to: vnDayAgo(0) }

  it('summarises opening, in, out and closing from the live ledger', async () => {
    const { p } = await scenario()
    const { opening, rows, products } = await loadLedger(payload, period)
    const s = stockSummary(opening, rows, products).find((x) => x.productId === p.id)
    expect(s).toMatchObject({ sku: p.sku, openQty: 10, openValue: 1_000_000, inQty: 5, inValue: 650_000, outQty: 4, outValue: 440_000, closeQty: 11, closeValue: 1_210_000 })
    expect(s!.openQty + s!.inQty - s!.outQty).toBe(s!.closeQty)
  })

  it('shows the closing balance as the product stock and the card line by line', async () => {
    const { p, order } = await scenario()
    const { opening, rows } = await loadLedger(payload, { ...period, productId: p.id })
    const lines = stockCard(opening.get(p.id) ?? { qty: 0, value: 0 }, rows)
    expect(lines.map((l) => [l.inQty, l.outQty, l.balanceQty, l.balanceValue])).toEqual([
      [5, 0, 15, 1_650_000],
      [0, 3, 12, 1_320_000],
      [0, 1, 11, 1_210_000],
    ])
    expect(rows[1].docCode).toBe((await payload.findByID({ collection: 'orders', id: order.id, overrideAccess: true, depth: 0 })).code)
    expect(rows[0].docCode).toMatch(/^NM-/)
    expect(rows.every((r) => r.productId === p.id)).toBe(true)
  })

  it('leaves cancelled rows out, and before-period rows form the opening', async () => {
    const { p, xh } = await scenario()
    await cancelVoucher(await staffReq(), xh.id, 'nhầm')
    const { opening, rows, products } = await loadLedger(payload, period)
    const s = stockSummary(opening, rows, products).find((x) => x.productId === p.id)
    expect(s).toMatchObject({ outQty: 3, outValue: 330_000, closeQty: 12, closeValue: 1_320_000 })
    // A period that starts after everything: the product only has an opening.
    const later = await loadLedger(payload, { from: vnDayAgo(-1), to: vnDayAgo(-1), productId: p.id })
    expect(later.rows).toHaveLength(0)
    expect(later.opening.get(p.id)).toEqual({ qty: 12, value: 1_320_000 })
  })

  const missingOf = async (id: number) => (await loadLedger(payload, { ...period, productId: id })).costMissingIds.has(id)

  it('lists a product created with stock and no cost', async () => {
    const p = await newProduct(payload, { stockQty: 3 })
    const { opening, rows, products, costMissingIds } = await loadLedger(payload, { ...period, productId: p.id })
    expect(costMissingIds.has(p.id)).toBe(true)
    expect(missingCost(stockSummary(opening, rows, products), costMissingIds)).toEqual([p.sku])
  })

  it('does not list a product whose sale from zero stock was settled by a later purchase', async () => {
    const p = await newProduct(payload, { allowPreorder: true })
    const o = await newOrder(p.id, 2)
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'confirmed' }, overrideAccess: true })
    expect(await missingOf(p.id)).toBe(true)
    await postPurchase(payload, user, [{ product: p.id, qty: 5, unitCost: 100000 }])
    expect(await missingOf(p.id)).toBe(false)
  })

  it('does not list a product with a priced purchase, nor one without rows', async () => {
    const p = await newProduct(payload)
    await postPurchase(payload, user, [{ product: p.id, qty: 1, unitCost: 5 }])
    expect(await missingOf(p.id)).toBe(false)
    expect(await missingOf((await newProduct(payload)).id)).toBe(false)
  })

  it('nhap-xuat-ton answers an xlsx with the title row 4 and the product row', async () => {
    const { p } = await scenario()
    const res = await call('nhap-xuat-ton', period)
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toContain('spreadsheetml.sheet')
    expect(res.headers.get('Content-Disposition')).toContain(`nhap-xuat-ton_${period.from}_${period.to}.xlsx`)
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load((await res.arrayBuffer()) as ArrayBuffer)
    const ws = wb.worksheets[0]
    expect(String(ws.getRow(2).getCell(1).value)).toContain(period.from.split('-').reverse().join('/'))
    expect(ws.getRow(4).getCell(1).value).toBe('STT')
    let row: ExcelJS.Row | undefined
    ws.eachRow((r) => { if (r.getCell(2).value === p.sku) row = r })
    expect(row).toBeDefined()
    expect(row!.values).toEqual(expect.arrayContaining([10, 1_000_000, 5, 650_000, 4, 440_000, 11, 1_210_000]))
    expect(String(ws.getRow(ws.rowCount).getCell(1).value)).toBe('Tổng cộng')
  })

  it('the-kho needs a product, and answers that product card', async () => {
    const { p } = await scenario()
    expect((await call('the-kho', period)).status).toBe(400)
    expect((await call('the-kho', { ...period, product: '999999999' })).status).toBe(404)
    const res = await call('the-kho', { ...period, product: String(p.id) })
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Disposition')).toContain(`the-kho_${p.sku}_${period.from}_${period.to}.xlsx`)
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load((await res.arrayBuffer()) as ArrayBuffer)
    const ws = wb.worksheets[0]
    expect(ws.getRow(4).getCell(1).value).toBe('Ngày')
    expect(ws.rowCount).toBeGreaterThanOrEqual(8)
  })

  it('refuses anonymous callers, unknown reports and bad dates', async () => {
    expect((await call('nhap-xuat-ton', period, null)).status).toBe(401)
    expect((await call('lai-gop', period)).status).toBe(404)
    expect((await call('nhap-xuat-ton', { from: '2026-02-31', to: '2026-03-01' })).status).toBe(400)
  })
})
