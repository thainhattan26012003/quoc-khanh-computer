import ExcelJS from 'exceljs'
import { getPayload, type Payload, type PayloadRequest } from 'payload'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import { productExportEndpoint, productImportEndpoint } from '@/endpoints/excel'
import { revalidateAfterCommit } from '@/hooks/revalidate'
import { EXCEL_COLUMNS } from '@/lib/excel/rowToProduct'

// Theo dõi revalidateAfterCommit mà vẫn chạy bản thật: dryRun không được làm mới cache trang khách.
vi.mock('@/hooks/revalidate', async (importOriginal) => {
  const mod = await importOriginal<typeof import('@/hooks/revalidate')>()
  return { ...mod, revalidateAfterCommit: vi.fn(mod.revalidateAfterCommit) }
})

let payload: Payload
let user: { id: number | string; collection: string }
const run = Date.now().toString(36)

const reqOf = (extra: Record<string, unknown>) => ({ payload, context: {}, ...extra }) as unknown as PayloadRequest

/** Rows follow EXCEL_COLUMNS (10 columns). */
async function xlsxFile(rows: unknown[][]): Promise<File> {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('S')
  ws.addRow([...EXCEL_COLUMNS])
  rows.forEach((r) => ws.addRow(r))
  const buf = (await wb.xlsx.writeBuffer()) as ArrayBuffer
  return new File([buf], 'x.xlsx')
}
const importWith = async (file: File, createMissing = false, extra: Record<string, string> = {}) => {
  const fd = new FormData()
  fd.set('file', file)
  if (createMissing) fd.set('createMissing', '1')
  for (const [k, v] of Object.entries(extra)) fd.set(k, v)
  const res = await productImportEndpoint.handler(reqOf({ user, formData: async () => fd }))
  return { status: res.status, body: await res.json() }
}

const ledgerCount = async (id: number) => (await payload.count({ collection: 'stock-movements', where: { product: { equals: id } }, overrideAccess: true })).totalDocs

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
    expect(row!.getCell(9).value).toBe("'+1+1")
    // round trip: re-import the exported workbook, name stays the same
    const buf = (await wb.xlsx.writeBuffer()) as ArrayBuffer
    const { body } = await importWith(new File([buf], 'x.xlsx'))
    expect(body.errors.filter((x: { row: number }) => x.row)).toBeDefined()
    const after = await payload.findByID({ collection: 'products', id: p.id, overrideAccess: true })
    expect(after.name).toBe(evil)
    expect(after.shortSpecs).toBe('+1+1')
  })

  it('updates matching SKUs, leaves stock alone with a warning, and reports bad rows', async () => {
    const p = await payload.create({ collection: 'products', data: { name: `Cũ ${run}`, sku: `UP-${run}`, price: 1000000, stockQty: 2, status: 'draft' }, overrideAccess: true })
    const ledgerBefore = await ledgerCount(p.id)
    const file = await xlsxFile([
      [`UP-${run}`, `Mới ${run}`, null, null, '12.490.000', null, 9, 24, 'i5 · 16GB', 'Đã đăng'],
      [`NOPE-${run}`, 'Không có', null, null, 1000, null, 1, null, null, null],
      [null, 'Thiếu sku', null, null, 1000, null, 1, null, null, null],
      [`UP2-${run}`, null, 'Danh mục lạ', null, null, null, null, null, null, null],
    ])
    const { status, body } = await importWith(file)
    expect(status).toBe(200)
    expect(body.updated).toBe(1)
    expect(body.created).toBe(0)
    expect(body.errors.map((e: { row: number }) => e.row)).toEqual([3, 4, 5])
    expect(body.errors[1].message).toBe('Thiếu SKU')
    const after = await payload.findByID({ collection: 'products', id: p.id, overrideAccess: true })
    expect(after).toMatchObject({ name: `Mới ${run}`, price: 12490000, stockQty: 2, warrantyMonths: 24, status: 'published', shortSpecs: 'i5 · 16GB' })
    expect(body.warnings).toEqual([{ row: 2, message: 'Cột Tồn chỉ để xem. Đổi tồn bằng phiếu kiểm kê.' }])
    expect(await ledgerCount(p.id)).toBe(ledgerBefore)
  })

  it('creates missing SKUs only when asked, always with stock 0 whatever Tồn says', async () => {
    const file = await xlsxFile([[`NEW-${run}`, `Hàng mới ${run}`, null, null, 500000, null, 3, null, null, null]])
    expect((await importWith(file)).body.created).toBe(0)
    const res = await importWith(file, true)
    expect(res.body).toMatchObject({ created: 1, updated: 0, errors: [], warnings: [{ row: 2, message: 'Cột Tồn chỉ để xem. Đổi tồn bằng phiếu kiểm kê.' }] })
    const made = await payload.find({ collection: 'products', where: { sku: { equals: `NEW-${run}` } }, overrideAccess: true })
    expect(made.docs[0]).toMatchObject({ price: 500000, stockQty: 0, status: 'draft' })
  })

  it('dryRun=1 đọc và kiểm đủ mọi dòng nhưng không ghi gì; gửi lại không có dryRun thì ghi', async () => {
    const p = await payload.create({ collection: 'products', data: { name: `Thử ${run}`, sku: `DR-${run}`, price: 1000000, stockQty: 0, status: 'draft' }, overrideAccess: true })
    const file = await xlsxFile([
      [`DR-${run}`, null, null, null, 1250000, null, null, null, null, null],
      [`DRNEW-${run}`, `Hàng thử mới ${run}`, null, null, 300000, null, null, null, null, null],
      [`DRBAD-${run}`, `Sai danh mục ${run}`, 'Danh mục không có', null, 1000, null, null, null, null, null],
    ])
    const countNew = async () => (await payload.count({ collection: 'products', where: { sku: { equals: `DRNEW-${run}` } }, overrideAccess: true })).totalDocs
    vi.mocked(revalidateAfterCommit).mockClear()

    const preview = await importWith(file, true, { dryRun: '1' })
    expect(preview.status).toBe(200)
    expect(preview.body).toEqual({ updated: 1, created: 1, errors: [{ row: 4, message: 'Không có danh mục "Danh mục không có"' }], warnings: [], dryRun: true })
    expect((await payload.findByID({ collection: 'products', id: p.id, overrideAccess: true })).price).toBe(1000000)
    expect(await countNew()).toBe(0)
    expect(revalidateAfterCommit).not.toHaveBeenCalled()

    const applied = await importWith(file, true)
    expect(applied.status).toBe(200)
    expect(applied.body).toEqual({ updated: 1, created: 1, errors: [{ row: 4, message: 'Không có danh mục "Danh mục không có"' }], warnings: [] })
    expect((await payload.findByID({ collection: 'products', id: p.id, overrideAccess: true })).price).toBe(1250000)
    expect(await countNew()).toBe(1)
    expect(revalidateAfterCommit).toHaveBeenCalled()
  })

  it('dryRun nhận "true" và "on"; giá trị khác thì ghi như thường', async () => {
    const p = await payload.create({ collection: 'products', data: { name: `Thử2 ${run}`, sku: `DR2-${run}`, price: 1000, stockQty: 0, status: 'draft' }, overrideAccess: true })
    const price = async () => (await payload.findByID({ collection: 'products', id: p.id, overrideAccess: true })).price
    const file = async (v: number) => xlsxFile([[`DR2-${run}`, null, null, null, v, null, null, null, null, null]])
    for (const flag of ['true', 'on']) {
      const { body } = await importWith(await file(2000), false, { dryRun: flag })
      expect(body).toMatchObject({ updated: 1, dryRun: true })
      expect(await price()).toBe(1000)
    }
    const { body } = await importWith(await file(3000), false, { dryRun: '0' })
    expect(body.dryRun).toBeUndefined()
    expect(await price()).toBe(3000)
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
  const stock = async (id: number | string) => (await payload.findByID({ collection: 'products', id, overrideAccess: true })).stockQty

  it('exports Tồn for viewing without the "Tồn lúc xuất" column or the hidden stamp sheet', async () => {
    await payload.create({ collection: 'products', data: { name: `View ${run}`, sku: `VW-${run}`, price: 100000, stockQty: 10, status: 'published' }, overrideAccess: true })
    const { wb, rowOf } = await exportedFile()
    expect(rowOf(`VW-${run}`).getCell(7).value).toBe(10)
    expect(wb.worksheets).toHaveLength(1)
  })

  it('an unchanged re-import of an export keeps stock', async () => {
    const p = await payload.create({ collection: 'products', data: { name: `Keep ${run}`, sku: `KP-${run}`, price: 100000, stockQty: 10, status: 'published' }, overrideAccess: true })
    const { wb } = await exportedFile()
    const { body } = await importWith(await asFile(wb))
    expect(body.errors).toEqual([])
    expect(await stock(p.id)).toBe(10)
  })

  it('a Tồn that differs from the current stock is ignored with a warning; the same value gives none', async () => {
    const p = await payload.create({ collection: 'products', data: { name: `Same ${run}`, sku: `SM-${run}`, price: 100000, stockQty: 4, status: 'published' }, overrideAccess: true })
    const q = await payload.create({ collection: 'products', data: { name: `Diff ${run}`, sku: `DF-${run}`, price: 100000, stockQty: 4, status: 'published' }, overrideAccess: true })
    const { body } = await importWith(await xlsxFile([
      [p.sku, null, null, null, null, null, 4, null, null, null],
      [q.sku, null, null, null, null, null, 99, null, null, null],
    ]))
    expect(body).toMatchObject({ updated: 2, errors: [], warnings: [{ row: 3, message: 'Cột Tồn chỉ để xem. Đổi tồn bằng phiếu kiểm kê.' }] })
    expect(await stock(p.id)).toBe(4)
    expect(await stock(q.id)).toBe(4)
  })

  it('a file from before the change, with "Tồn lúc xuất" and its stamp sheet, still imports; stock stays', async () => {
    const p = await payload.create({ collection: 'products', data: { name: `Old ${run}`, sku: `OD-${run}`, price: 100000, stockQty: 4, status: 'published' }, overrideAccess: true })
    const wb = new ExcelJS.Workbook()
    const ws = wb.addWorksheet('S')
    ws.addRow(['SKU', 'Tên', 'Danh mục', 'Hãng', 'Giá bán', 'Giá gốc', 'Tồn', 'Tồn lúc xuất', 'Bảo hành (tháng)', 'Thông số ngắn', 'Trạng thái'])
    ws.addRow([p.sku, `Old2 ${run}`, null, null, null, null, 9, 4, null, null, null])
    wb.addWorksheet('_xuat', { state: 'veryHidden' }).getCell('A1').value = 'x'
    const { body } = await importWith(await asFile(wb))
    expect(body).toMatchObject({ updated: 1, errors: [] })
    expect(await stock(p.id)).toBe(4)
    expect((await payload.findByID({ collection: 'products', id: p.id, overrideAccess: true })).name).toBe(`Old2 ${run}`)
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
