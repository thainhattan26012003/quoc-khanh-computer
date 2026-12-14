import ExcelJS from 'exceljs'
import { getPayload, type Payload, type PayloadRequest } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { productExportEndpoint, productImportEndpoint } from '@/endpoints/excel'
import { EXCEL_COLUMNS } from '@/lib/excel/rowToProduct'
import { stampExport } from '../helpers/excel'

let payload: Payload
let user: { id: number | string; collection: string }
const run = Date.now().toString(36)

const reqOf = (extra: Record<string, unknown>) => ({ payload, context: {}, ...extra }) as unknown as PayloadRequest

/** Rows are the 10 legacy columns; `atExport` (optional) fills the "Tồn lúc xuất" column. Stamped as an export unless `stamped` is false. */
async function xlsxFile(rows: unknown[][], atExport: (number | null)[] = [], stamped = true): Promise<File> {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('S')
  ws.addRow([...EXCEL_COLUMNS])
  rows.forEach((r, i) => ws.addRow([...r.slice(0, 7), atExport[i] ?? null, ...r.slice(7)]))
  if (stamped) stampExport(wb)
  const buf = (await wb.xlsx.writeBuffer()) as ArrayBuffer
  return new File([buf], 'x.xlsx')
}
const importWith = async (file: File, createMissing = false) => {
  const fd = new FormData()
  fd.set('file', file)
  if (createMissing) fd.set('createMissing', '1')
  const res = await productImportEndpoint.handler(reqOf({ user, formData: async () => fd }))
  return { status: res.status, body: await res.json() }
}

describe('excel endpoints', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    const u = await payload.create({ collection: 'users', data: { email: `xl-${run}@test.local`, password: 'Passw0rd!x', name: 'XL' } })
    user = { id: u.id, collection: 'users' }
  })

  it('rejects anonymous callers', async () => {
    expect((await productExportEndpoint.handler(reqOf({}))).status).toBe(401)
    expect((await productImportEndpoint.handler(reqOf({}))).status).toBe(401)
  })

  it('exports an xlsx attachment with the agreed columns', async () => {
    await payload.create({ collection: 'products', data: { name: `Xuất ${run}`, sku: `XP-${run}`, price: 1500000, stockQty: 0, status: 'published' }, overrideAccess: true })
    const res = await productExportEndpoint.handler(reqOf({ user }))
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Disposition')).toBe('attachment; filename="san-pham.xlsx"')
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load((await res.arrayBuffer()) as ArrayBuffer)
    const ws = wb.worksheets[0]
    expect((ws.getRow(1).values as unknown[]).slice(1)).toEqual([...EXCEL_COLUMNS])
    let found = false
    ws.eachRow((row) => { if (row.getCell(1).value === `XP-${run}`) found = true })
    expect(found).toBe(true)
  })

  it('neutralises formulas on export and round-trips the original value', async () => {
    const evil = `=HYPERLINK("x") ${run}`
    const p = await payload.create({ collection: 'products', data: { name: evil, sku: `EV-${run}`, shortSpecs: '+1+1', price: 100000, stockQty: 0, status: 'draft' }, overrideAccess: true })
    const res = await productExportEndpoint.handler(reqOf({ user }))
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load((await res.arrayBuffer()) as ArrayBuffer)
    let row: ExcelJS.Row | undefined
    wb.worksheets[0].eachRow((r) => { if (r.getCell(1).value === `EV-${run}`) row = r })
    expect(row).toBeDefined()
    const cell = row!.getCell(2)
    expect(cell.type).toBe(ExcelJS.ValueType.String)
    expect(cell.value).toBe("'" + evil)
    expect(row!.getCell(10).value).toBe("'+1+1")
    // round trip: re-import the exported workbook, name stays the same
    const buf = (await wb.xlsx.writeBuffer()) as ArrayBuffer
    const { body } = await importWith(new File([buf], 'x.xlsx'))
    expect(body.errors.filter((x: { row: number }) => x.row)).toBeDefined()
    const after = await payload.findByID({ collection: 'products', id: p.id, overrideAccess: true })
    expect(after.name).toBe(evil)
    expect(after.shortSpecs).toBe('+1+1')
  })

  it('updates matching SKUs, records the stock note, and reports bad rows', async () => {
    const p = await payload.create({ collection: 'products', data: { name: `Cũ ${run}`, sku: `UP-${run}`, price: 1000000, stockQty: 2, status: 'draft' }, overrideAccess: true })
    const file = await xlsxFile([
      [`UP-${run}`, `Mới ${run}`, null, null, '12.490.000', null, 9, 24, 'i5 · 16GB', 'Đã đăng'],
      [`NOPE-${run}`, 'Không có', null, null, 1000, null, 1, null, null, null],
      [null, 'Thiếu sku', null, null, 1000, null, 1, null, null, null],
      [`UP2-${run}`, null, 'Danh mục lạ', null, null, null, null, null, null, null],
    ], [2])
    const { status, body } = await importWith(file)
    expect(status).toBe(200)
    expect(body.updated).toBe(1)
    expect(body.created).toBe(0)
    expect(body.errors.map((e: { row: number }) => e.row)).toEqual([3, 4, 5])
    expect(body.errors[1].message).toBe('Thiếu SKU')
    const after = await payload.findByID({ collection: 'products', id: p.id, overrideAccess: true })
    expect(after).toMatchObject({ name: `Mới ${run}`, price: 12490000, stockQty: 9, warrantyMonths: 24, status: 'published', shortSpecs: 'i5 · 16GB' })
    const mv = await payload.find({ collection: 'stock-movements', where: { product: { equals: p.id }, note: { equals: 'Nhập Excel (điều chỉnh +7)' } }, overrideAccess: true })
    expect(mv.docs[0]?.qtyChange).toBe(7)
  })

  it('creates missing SKUs only when asked', async () => {
    const file = await xlsxFile([[`NEW-${run}`, `Hàng mới ${run}`, null, null, 500000, null, 3, null, null, null]])
    expect((await importWith(file)).body.created).toBe(0)
    const res = await importWith(file, true)
    expect(res.body).toMatchObject({ created: 1, updated: 0, errors: [] })
    const made = await payload.find({ collection: 'products', where: { sku: { equals: `NEW-${run}` } }, overrideAccess: true })
    expect(made.docs[0]).toMatchObject({ price: 500000, stockQty: 3, status: 'draft' })
  })

  it('rejects a non-xlsx upload', async () => {
    const res = await importWith(new File(['nope'], 'x.xlsx'))
    expect(res.status).toBe(400)
  })

  async function exportedFile(): Promise<{ wb: ExcelJS.Workbook; ws: ExcelJS.Worksheet; rowOf: (sku: string) => ExcelJS.Row }> {
    const res = await productExportEndpoint.handler(reqOf({ user }))
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load((await res.arrayBuffer()) as ArrayBuffer)
    const ws = wb.worksheets[0]
    const rowOf = (sku: string) => {
      let found: ExcelJS.Row | undefined
      ws.eachRow((r) => { if (r.getCell(1).value === sku) found = r })
      if (!found) throw new Error(`row ${sku} missing`)
      return found
    }
    return { wb, ws, rowOf }
  }
  const asFile = async (wb: ExcelJS.Workbook) => new File([(await wb.xlsx.writeBuffer()) as ArrayBuffer], 'x.xlsx')
  const sell = async (productId: number | string, qty: number) => {
    const o = await payload.create({
      collection: 'orders',
      data: { source: 'store', status: 'confirmed', customerName: 'Khách', payment: 'cod', lines: [{ product: productId, nameSnapshot: 'x', unitPrice: 1000, qty }] } as never,
      overrideAccess: true,
    })
    return o
  }
  const stock = async (id: number | string) => (await payload.findByID({ collection: 'products', id, overrideAccess: true })).stockQty

  it('exports "Tồn lúc xuất" next to Tồn, and an unchanged re-import keeps sales made after the export', async () => {
    const p = await payload.create({ collection: 'products', data: { name: `Delta ${run}`, sku: `DL-${run}`, price: 100000, stockQty: 10, status: 'published' }, overrideAccess: true })
    const { wb, rowOf } = await exportedFile()
    expect(rowOf(`DL-${run}`).getCell(7).value).toBe(10)
    expect(rowOf(`DL-${run}`).getCell(8).value).toBe(10)
    await sell(p.id, 2)
    expect(await stock(p.id)).toBe(8)
    const { body } = await importWith(await asFile(wb))
    expect(body.errors).toEqual([])
    expect(await stock(p.id)).toBe(8)
  })

  it('applies only the delta of an edited Tồn on top of sales made after the export', async () => {
    const p = await payload.create({ collection: 'products', data: { name: `Delta2 ${run}`, sku: `D2-${run}`, price: 100000, stockQty: 10, status: 'published' }, overrideAccess: true })
    const { wb, rowOf } = await exportedFile()
    rowOf(`D2-${run}`).getCell(7).value = 15
    await sell(p.id, 2)
    const { body } = await importWith(await asFile(wb))
    expect(body.errors).toEqual([])
    expect(await stock(p.id)).toBe(13) // 10 - 2 + 5
    const mv = await payload.find({ collection: 'stock-movements', where: { product: { equals: p.id }, note: { equals: 'Nhập Excel (điều chỉnh +5)' } }, overrideAccess: true })
    expect(mv.docs[0]?.qtyChange).toBe(5)
  })

  it('skips stock for existing products when "Tồn lúc xuất" is missing (warning) but still sets it for created ones', async () => {
    const p = await payload.create({ collection: 'products', data: { name: `Old ${run}`, sku: `OL-${run}`, price: 100000, stockQty: 4, status: 'published' }, overrideAccess: true })
    const file = await xlsxFile([
      [`OL-${run}`, `Old2 ${run}`, null, null, null, null, 99, null, null, null],
      [`NW-${run}`, `New ${run}`, null, null, 1000, null, 6, null, null, null],
    ])
    const { body } = await importWith(file, true)
    expect(body).toMatchObject({ updated: 1, created: 1, errors: [] })
    expect(body.warnings).toEqual([{ row: 2, message: 'Thiếu cột Tồn lúc xuất — bỏ qua tồn kho' }])
    expect(await stock(p.id)).toBe(4)
    const made = await payload.find({ collection: 'products', where: { sku: { equals: `NW-${run}` } }, overrideAccess: true })
    expect(made.docs[0].stockQty).toBe(6)
  })

  it('re-importing one export applies its stock edit once; a later edit of that file applies only the difference', async () => {
    const p = await payload.create({ collection: 'products', data: { name: `Re ${run}`, sku: `RE-${run}`, price: 100000, stockQty: 10, status: 'published' }, overrideAccess: true })
    const { wb, rowOf } = await exportedFile()
    rowOf(`RE-${run}`).getCell(7).value = 15
    await sell(p.id, 2)
    expect((await importWith(await asFile(wb))).body.errors).toEqual([])
    expect(await stock(p.id)).toBe(13)
    expect((await importWith(await asFile(wb))).body.errors).toEqual([])
    expect(await stock(p.id)).toBe(13)
    rowOf(`RE-${run}`).getCell(7).value = 12
    await importWith(await asFile(wb))
    expect(await stock(p.id)).toBe(10) // 10 - 2 sold + 2 net edit
    const ledger = await payload.find({ collection: 'stock-movements', where: { product: { equals: p.id } }, overrideAccess: true, pagination: false })
    expect(ledger.docs.reduce((sum, m) => sum + m.qtyChange, 0)).toBe(10)
  })

  it('two uploads of the same file at the same time apply its stock edit once', async () => {
    const p = await payload.create({ collection: 'products', data: { name: `Twice ${run}`, sku: `TW-${run}`, price: 100000, stockQty: 10, status: 'published' }, overrideAccess: true })
    const { wb, rowOf } = await exportedFile()
    rowOf(`TW-${run}`).getCell(7).value = 15
    const file = await asFile(wb)
    await Promise.all([importWith(file), importWith(file)])
    expect(await stock(p.id)).toBe(15)
  })

  it('two copies of one export do not undo each other: a row left at its export value leaves stock alone', async () => {
    const p = await payload.create({ collection: 'products', data: { name: `Copy ${run}`, sku: `CP-${run}`, price: 100000, stockQty: 10, status: 'published' }, overrideAccess: true })
    const { wb, rowOf } = await exportedFile()
    const copyY = await asFile(wb)
    rowOf(`CP-${run}`).getCell(7).value = 12
    await importWith(await asFile(wb))
    expect(await stock(p.id)).toBe(12)
    expect((await importWith(copyY)).body.errors).toEqual([])
    expect(await stock(p.id)).toBe(12)
  })

  it('a workbook that is not an export leaves stock of existing products alone (warning) but sets it for new ones', async () => {
    const p = await payload.create({ collection: 'products', data: { name: `Hand ${run}`, sku: `HB-${run}`, price: 100000, stockQty: 4, status: 'published' }, overrideAccess: true })
    const file = await xlsxFile([
      [`HB-${run}`, `Hand2 ${run}`, null, null, null, null, 9, null, null, null],
      [`HN-${run}`, `HandNew ${run}`, null, null, 1000, null, 6, null, null, null],
    ], [4], false)
    const { body } = await importWith(file, true)
    expect(body).toMatchObject({ updated: 1, created: 1, errors: [] })
    expect(body.warnings).toEqual([{ row: 2, message: 'File không phải bản xuất từ hệ thống — bỏ qua tồn kho. Hãy xuất file mới rồi sửa trên đó.' }])
    expect(await stock(p.id)).toBe(4)
    expect((await payload.findByID({ collection: 'products', id: p.id, overrideAccess: true })).name).toBe(`Hand2 ${run}`)
    const made = await payload.find({ collection: 'products', where: { sku: { equals: `HN-${run}` } }, overrideAccess: true })
    expect(made.docs[0].stockQty).toBe(6)
  })

  it('round-trips "Liên hệ báo giá" without losing the flag or the stored price', async () => {
    const p = await payload.create({ collection: 'products', data: { name: `LH ${run}`, sku: `LH-${run}`, price: 777000, contactForPrice: true, stockQty: 1, status: 'published' }, overrideAccess: true })
    const { wb, rowOf } = await exportedFile()
    expect(rowOf(`LH-${run}`).getCell(5).value).toBe('Liên hệ')
    expect((await importWith(await asFile(wb))).body.errors).toEqual([])
    const after = await payload.findByID({ collection: 'products', id: p.id, overrideAccess: true })
    expect(after).toMatchObject({ contactForPrice: true, price: 777000 })
    // a number turns the flag off and sets the price
    rowOf(`LH-${run}`).getCell(5).value = 800000
    await importWith(await asFile(wb))
    expect(await payload.findByID({ collection: 'products', id: p.id, overrideAccess: true })).toMatchObject({ contactForPrice: false, price: 800000 })
  })
})
