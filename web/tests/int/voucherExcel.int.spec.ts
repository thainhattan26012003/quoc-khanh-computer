import ExcelJS from 'exceljs'
import { createLocalReq, getPayload, type Payload, type PayloadRequest } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { voucherImportEndpoint, voucherTemplateEndpoint } from '@/endpoints/vouchers'
import { postVoucher } from '@/lib/inventory/vouchers'
import type { User } from '@/payload-types'
import { newProduct, type StaffUser } from '../helpers/inventory'

let payload: Payload
let user: StaffUser
const run = Date.now().toString(36)

const reqOf = (extra: Record<string, unknown>) => ({ payload, context: { skipRevalidate: true }, ...extra }) as unknown as PayloadRequest

async function template(type: string, who: StaffUser | null = user) {
  const res = await voucherTemplateEndpoint.handler(reqOf({ user: who, query: { type } }))
  return res
}
async function upload(rows: unknown[][], type: string, header: string[]) {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('S')
  ws.addRow(header)
  rows.forEach((r) => ws.addRow(r))
  const fd = new FormData()
  fd.set('file', new File([(await wb.xlsx.writeBuffer()) as ArrayBuffer], 'x.xlsx'))
  fd.set('type', type)
  const res = await voucherImportEndpoint.handler(reqOf({ user, formData: async () => fd }))
  return { status: res.status, body: await res.json() }
}
const KK = ['SKU', 'Tên', 'Tồn hệ thống', 'Số đếm']
const DK = ['SKU', 'Tên', 'Số lượng', 'Giá nhập (chưa VAT)']
const voucherCount = async () => (await payload.count({ collection: 'inventory-vouchers', overrideAccess: true })).totalDocs
const stockOf = async (id: number) => (await payload.findByID({ collection: 'products', id, overrideAccess: true, depth: 0 })).stockQty

describe('voucher Excel templates and import', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    const u = await payload.create({ collection: 'users', data: { email: `vx-${run}@test.local`, password: 'Passw0rd!x', name: 'VX' } })
    user = { id: u.id, collection: 'users' }
  })

  it('rejects anonymous callers and unknown types', async () => {
    expect((await template('stocktake', null)).status).toBe(401)
    expect((await template('purchase')).status).toBe(400)
    const anon = await voucherImportEndpoint.handler(reqOf({ user: null }))
    expect(anon.status).toBe(401)
  })

  it('stocktake template has the 4 columns and the system stock', async () => {
    const p = await newProduct(payload, { stockQty: 6 })
    const res = await template('stocktake')
    expect(res.status).toBe(200)
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load((await res.arrayBuffer()) as ArrayBuffer)
    const ws = wb.worksheets[0]
    expect((ws.getRow(1).values as unknown[]).slice(1)).toEqual(KK)
    let row: ExcelJS.Row | undefined
    ws.eachRow((r) => { if (r.getCell(1).value === p.sku) row = r })
    expect(row!.getCell(3).value).toBe(6)
    expect(row!.getCell(4).value).toBeNull()
  })

  it('stocktake upload: 2 counted rows + 1 blank → draft KK with 2 lines; posting sets stock to the count', async () => {
    const [a, b, c] = [await newProduct(payload, { stockQty: 3 }), await newProduct(payload, { stockQty: 3 }), await newProduct(payload, { stockQty: 3 })]
    const { status, body } = await upload([[a.sku, '', 3, 8], [b.sku, '', 3, null], [c.sku, '', 3, 0]], 'stocktake', KK)
    expect(status).toBe(200)
    expect(body.lines).toBe(2)
    const v = await payload.findByID({ collection: 'inventory-vouchers', id: body.id, overrideAccess: true, depth: 0 })
    expect(v).toMatchObject({ type: 'stocktake', status: 'draft' })
    expect(v.lines).toHaveLength(2)
    expect(await stockOf(a.id)).toBe(3)
    const req = await createLocalReq({ user: user as unknown as User & { collection: 'users' }, context: { skipRevalidate: true } }, payload)
    await postVoucher(req, body.id)
    expect(await stockOf(a.id)).toBe(8)
    expect(await stockOf(b.id)).toBe(3)
    expect(await stockOf(c.id)).toBe(0)
  })

  it('unknown SKU → 400 with errors and no voucher is created', async () => {
    const a = await newProduct(payload)
    const before = await voucherCount()
    const { status, body } = await upload([[a.sku, '', 0, 1], [`NOPE-${run}`, '', 0, 2]], 'stocktake', KK)
    expect(status).toBe(400)
    expect(body.errors).toEqual([{ row: 3, message: expect.stringContaining(`NOPE-${run}`) }])
    expect(await voucherCount()).toBe(before)
  })

  it('a file with no usable line → 400, nothing created', async () => {
    const a = await newProduct(payload)
    const before = await voucherCount()
    const { status, body } = await upload([[a.sku, '', 0, null]], 'stocktake', KK)
    expect(status).toBe(400)
    expect(body.errors.length).toBeGreaterThan(0)
    expect(await voucherCount()).toBe(before)
  })

  it('opening template upload → draft DK with unitCost, never posted', async () => {
    const p = await newProduct(payload)
    const res = await template('opening')
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load((await res.arrayBuffer()) as ArrayBuffer)
    expect((wb.worksheets[0].getRow(1).values as unknown[]).slice(1)).toEqual(DK)
    const { status, body } = await upload([[p.sku, '', 4, 1500000]], 'opening', DK)
    expect(status).toBe(200)
    const v = await payload.findByID({ collection: 'inventory-vouchers', id: body.id, overrideAccess: true, depth: 0 })
    expect(v).toMatchObject({ type: 'opening', status: 'draft' })
    expect(v.lines?.[0]).toMatchObject({ qty: 4, unitCost: 1500000 })
    expect(await stockOf(p.id)).toBe(0)
  })

  it('opening upload with a missing price → 400', async () => {
    const p = await newProduct(payload)
    const { status, body } = await upload([[p.sku, '', 4, null]], 'opening', DK)
    expect(status).toBe(400)
    expect(body.errors[0].row).toBe(2)
  })

  it('opening round trip: the unchanged template fails only on the stocked product; with its price it makes one line', async () => {
    const zero = await newProduct(payload)
    const stocked = await newProduct(payload, { stockQty: 3 })
    const res = await template('opening')
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load((await res.arrayBuffer()) as ArrayBuffer)
    const ws = wb.worksheets[0]
    const rowOf = (sku: string) => {
      let n = 0
      ws.eachRow((r, i) => { if (r.getCell(1).value === sku) n = i })
      return n
    }
    const send = async () => {
      const fd = new FormData()
      fd.set('file', new File([(await wb.xlsx.writeBuffer()) as ArrayBuffer], 'x.xlsx'))
      fd.set('type', 'opening')
      const r = await voucherImportEndpoint.handler(reqOf({ user, formData: async () => fd }))
      return { status: r.status, body: await r.json() }
    }
    // other products of the shared DB may be stocked too: only look at ours
    const before = await voucherCount()
    const first = await send()
    expect(first.status).toBe(400)
    const rows = first.body.errors.map((e: { row: number; message: string }) => e.row)
    expect(rows).toContain(rowOf(stocked.sku))
    expect(rows).not.toContain(rowOf(zero.sku))
    expect(first.body.errors.find((e: { row: number }) => e.row === rowOf(stocked.sku)).message).toContain('Thiếu giá nhập')
    expect(await voucherCount()).toBe(before)

    // keep only our two rows' effect: blank every other quantity, then price ours
    ws.eachRow((r, i) => { if (i > 1 && r.getCell(1).value !== stocked.sku) r.getCell(3).value = null })
    ws.getRow(rowOf(stocked.sku)).getCell(4).value = 900000
    const second = await send()
    expect(second.status).toBe(200)
    expect(second.body.lines).toBe(1)
    const v = await payload.findByID({ collection: 'inventory-vouchers', id: second.body.id, overrideAccess: true, depth: 0 })
    expect(v.lines).toHaveLength(1)
    expect(v.lines?.[0]).toMatchObject({ product: stocked.id, qty: 3, unitCost: 900000 })
  })
})
