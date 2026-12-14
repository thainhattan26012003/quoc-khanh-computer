import ExcelJS from 'exceljs'
import { revalidateTag } from 'next/cache'
import { commitTransaction, createLocalReq, initTransaction, killTransaction, type Endpoint, type PayloadRequest } from 'payload'

import { EXCEL_COLUMNS, EXPORT_ID_SHEET, escapeCell, resolveByName, rowToProduct, type ProductInput } from '@/lib/excel/rowToProduct'
import { adjustStock } from '@/hooks/adjustStock'
import { json } from './shared'

const MAX_BYTES = 5 * 1024 * 1024
const MAX_ROWS = 3000

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/** exceljs cells can be rich text, formulas, hyperlinks, dates: flatten to a plain value. */
function cellValue(v: ExcelJS.CellValue): unknown {
  if (v === null || v === undefined) return undefined
  if (typeof v === 'object' && !(v instanceof Date)) {
    if ('result' in v) return cellValue(v.result as ExcelJS.CellValue)
    if ('richText' in v) return v.richText.map((r) => r.text).join('')
    if ('text' in v) return String(v.text)
    return undefined
  }
  return v
}

const statusLabel = (s?: string | null) => (s === 'published' ? 'Đã đăng' : 'Nháp')
const nameOf = (v: unknown): string => (v && typeof v === 'object' ? String((v as { name?: string }).name ?? '') : '')

export const productExportEndpoint: Endpoint = {
  path: '/export',
  method: 'get',
  handler: async (req) => {
    if (!req.user) return json({ error: 'unauthorized' }, 401)
    const { docs } = await req.payload.find({
      collection: 'products',
      limit: 0,
      pagination: false,
      depth: 1,
      sort: 'sku',
      overrideAccess: true,
    })
    const wb = new ExcelJS.Workbook()
    const ws = wb.addWorksheet('Sản phẩm')
    ws.addRow([...EXCEL_COLUMNS])
    ws.getRow(1).font = { bold: true }
    ws.views = [{ state: 'frozen', ySplit: 1 }]
    ws.columns = [14, 48, 22, 16, 14, 14, 8, 12, 16, 40, 12].map((width) => ({ width }))
    ws.getCell('H1').note = 'Chỉ để đối chiếu, không sửa cột này. Khi nhập lại, hệ thống chỉ cộng/trừ phần chênh giữa cột Tồn và cột này, nên đơn đã chốt sau lúc xuất không bị ghi đè.'
    for (const p of docs) {
      ws.addRow([
        escapeCell(p.sku),
        escapeCell(p.name),
        escapeCell(nameOf(p.category)),
        escapeCell(nameOf(p.brand)),
        p.contactForPrice || p.price == null ? 'Liên hệ' : p.price,
        p.compareAtPrice ?? null,
        p.stockQty ?? 0,
        p.stockQty ?? 0,
        p.warrantyMonths ?? null,
        escapeCell(p.shortSpecs ?? ''),
        statusLabel(p.status),
      ])
    }
    for (const col of ['E', 'F']) ws.getColumn(col).numFmt = '#,##0'
    wb.addWorksheet(EXPORT_ID_SHEET, { state: 'veryHidden' }).getCell('A1').value = crypto.randomUUID()
    const buf = await wb.xlsx.writeBuffer()
    return new Response(buf as ArrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': XLSX,
        'Content-Disposition': 'attachment; filename="san-pham.xlsx"',
        'Cache-Control': 'no-store',
      },
    })
  },
}

type RowError = { row: number; message: string }

const signed = (n: number) => (n > 0 ? `+${n}` : String(n))

function messageOf(e: unknown): string {
  const errs = (e as { data?: { errors?: { message?: string }[] } })?.data?.errors
  if (errs?.length) return errs.map((x) => x.message).filter(Boolean).join('; ')
  return e instanceof Error ? e.message : 'Lỗi không xác định'
}

async function importRows(req: PayloadRequest, ws: ExcelJS.Worksheet, createMissing: boolean, exportId: string | undefined) {
  const payload = req.payload
  const header = new Map<string, number>()
  ws.getRow(1).eachCell((cell, col) => {
    const label = String(cellValue(cell.value) ?? '').trim()
    if (label) header.set(label, col)
  })
  const errors: RowError[] = []
  const warnings: RowError[] = []
  if (!header.has('SKU')) return { updated: 0, created: 0, errors: [{ row: 1, message: 'Thiếu cột SKU ở dòng đầu' }] as RowError[], warnings }

  const [cats, brs] = await Promise.all([
    payload.find({ collection: 'categories', limit: 0, pagination: false, depth: 0, overrideAccess: true }),
    payload.find({ collection: 'brands', limit: 0, pagination: false, depth: 0, overrideAccess: true }),
  ])

  const parsed: { r: number; data: ProductInput; rowErrors: string[] }[] = []
  for (let r = 2; r <= ws.rowCount; r++) {
    const wsRow = ws.getRow(r)
    const raw: Record<string, unknown> = {}
    for (const [label, col] of header) raw[label] = cellValue(wsRow.getCell(col).value)
    if (Object.values(raw).every((v) => v === undefined || String(v).trim() === '')) continue
    const { data, errors: rowErrors } = rowToProduct(raw)
    parsed.push({ r, data, rowErrors })
  }
  // A SKU on two rows is ambiguous (which stock edit wins?) and would apply its delta twice: reject all of them.
  const rowsBySku = new Map<string, number[]>()
  for (const { r, data } of parsed) if (data.sku) rowsBySku.set(data.sku, [...(rowsBySku.get(data.sku) ?? []), r])

  let updated = 0
  let created = 0
  for (const { r, data, rowErrors } of parsed) {
    const rowProblems = [...rowErrors]
    const sameSku = rowsBySku.get(data.sku) ?? []
    if (sameSku.length > 1) rowProblems.push(`SKU ${data.sku} bị trùng ở các dòng ${sameSku.join(', ')}; giữ lại một dòng rồi nhập lại`)
    let categoryId: number | undefined
    let brandId: number | undefined
    if (data.categoryName) {
      categoryId = resolveByName(cats.docs, data.categoryName)
      if (categoryId === undefined) rowProblems.push(`Không có danh mục "${data.categoryName}"`)
    }
    if (data.brandName) {
      brandId = resolveByName(brs.docs, data.brandName)
      if (brandId === undefined) rowProblems.push(`Không có hãng "${data.brandName}"`)
    }
    if (rowProblems.length) {
      errors.push({ row: r, message: rowProblems.join('; ') })
      continue
    }

    try {
      const found = await payload.find({
        collection: 'products',
        where: { sku: { equals: data.sku } },
        limit: 1,
        depth: 0,
        overrideAccess: true,
      })
      const existing = found.docs[0]
      const patch = buildPatch(data, categoryId, brandId)
      if (existing) {
        // Stock is a delta against the export-time value, never an overwrite: sales confirmed since the export must survive.
        let stock: StockEdit | undefined
        if (data.stockQty !== undefined) {
          if (data.stockAtExport === undefined) {
            warnings.push({ row: r, message: 'Thiếu cột Tồn lúc xuất — bỏ qua tồn kho' })
          } else if (!exportId) {
            warnings.push({ row: r, message: 'File không phải bản xuất từ hệ thống — bỏ qua tồn kho. Hãy xuất file mới rồi sửa trên đó.' })
          } else if (data.stockQty !== data.stockAtExport) {
            // A row left at its export value says nothing about stock: it must not undo what another copy of this export applied.
            stock = { exportId, change: data.stockQty - data.stockAtExport }
          }
        }
        await updateRow(req, existing.id, patch, stock)
        updated += 1
      } else if (createMissing) {
        if (!data.name) {
          errors.push({ row: r, message: 'Thiếu Tên để tạo sản phẩm mới' })
          continue
        }
        await payload.create({
          collection: 'products',
          data: { stockQty: data.stockQty ?? 0, ...patch, sku: data.sku, name: data.name, status: data.status ?? 'draft' },
          req,
          context: { skipRevalidate: true },
          overrideAccess: true,
        })
        created += 1
      } else {
        errors.push({ row: r, message: `Không tìm thấy SKU ${data.sku} (bật "Tạo mới nếu chưa có" để tạo)` })
      }
    } catch (e) {
      errors.push({ row: r, message: messageOf(e) })
    }
  }
  return { updated, created, errors, warnings }
}

/** The stock change this export asks for, relative to its "Tồn lúc xuất" column. */
type StockEdit = { exportId: string; change: number }

/**
 * The row's fields and its stock change commit together, so the ledger never misses a stock change.
 * An export's change is applied at most once in total: ledger rows carry the export id, and only what
 * that export has not applied yet moves stock. Re-uploading a file (double submit, retry after a
 * timeout) therefore changes nothing, and a file edited again after an import applies only the new part.
 * The sum is read after payload.update has locked the product row, so two uploads at once see each other.
 */
async function updateRow(req: PayloadRequest, id: number, patch: Record<string, unknown>, stock: StockEdit | undefined) {
  const context = { skipRevalidate: true }
  const rowReq = await createLocalReq({ user: req.user ?? undefined, context }, req.payload)
  await initTransaction(rowReq)
  try {
    await req.payload.update({ collection: 'products', id, data: patch, req: rowReq, context, overrideAccess: true })
    if (stock) {
      const applied = await req.payload.find({
        collection: 'stock-movements',
        where: { product: { equals: id }, importRef: { equals: stock.exportId } },
        pagination: false,
        depth: 0,
        req: rowReq,
        overrideAccess: true,
      })
      const delta = stock.change - applied.docs.reduce((sum, m) => sum + m.qtyChange, 0)
      if (delta !== 0) {
        await adjustStock(rowReq, id, delta, { sale: false })
        await req.payload.create({
          collection: 'stock-movements',
          data: {
            product: id,
            qtyChange: delta,
            reason: 'manual_adjust',
            note: `Nhập Excel (điều chỉnh ${signed(delta)})`,
            importRef: stock.exportId,
            user: req.user?.collection === 'users' ? req.user.id : undefined,
          },
          req: rowReq,
          overrideAccess: true,
        })
      }
    }
    await commitTransaction(rowReq)
  } catch (e) {
    await killTransaction(rowReq)
    throw e
  }
}

function buildPatch(d: ProductInput, categoryId?: number, brandId?: number) {
  const patch: Record<string, unknown> = {}
  if (d.name !== undefined) patch.name = d.name
  if (categoryId !== undefined) patch.category = categoryId
  if (brandId !== undefined) patch.brand = brandId
  if (d.contactForPrice) {
    patch.contactForPrice = true // keep the stored price
  } else if (d.price !== undefined) {
    patch.price = d.price
    patch.contactForPrice = false
  }
  if (d.compareAtPrice !== undefined) patch.compareAtPrice = d.compareAtPrice
  if (d.warrantyMonths !== undefined) patch.warrantyMonths = d.warrantyMonths
  if (d.shortSpecs !== undefined) patch.shortSpecs = d.shortSpecs
  if (d.status !== undefined) patch.status = d.status
  return patch
}

export const productImportEndpoint: Endpoint = {
  path: '/import',
  method: 'post',
  handler: async (req) => {
    if (!req.user) return json({ error: 'unauthorized' }, 401)
    let form: FormData
    try {
      form = await req.formData!()
    } catch {
      return json({ error: 'bad_request', message: 'Cần gửi form multipart có trường file' }, 400)
    }
    const file = form.get('file')
    if (!(file instanceof File) || file.size === 0) return json({ error: 'bad_request', message: 'Chưa chọn file .xlsx' }, 400)
    if (file.size > MAX_BYTES) return json({ error: 'too_large', message: 'File quá 5MB' }, 413)
    const createMissing = ['1', 'true', 'on'].includes(String(form.get('createMissing') ?? ''))

    const wb = new ExcelJS.Workbook()
    try {
      await wb.xlsx.load((await file.arrayBuffer()) as ArrayBuffer)
    } catch {
      return json({ error: 'bad_file', message: 'Không đọc được file, cần .xlsx' }, 400)
    }
    const ws = wb.worksheets[0]
    if (!ws) return json({ error: 'bad_file', message: 'File không có trang tính' }, 400)
    if (ws.rowCount > MAX_ROWS) return json({ error: 'too_large', message: `Tối đa ${MAX_ROWS} dòng` }, 413)

    const stamp = wb.getWorksheet(EXPORT_ID_SHEET)?.getCell('A1').value
    const result = await importRows(req, ws, createMissing, typeof stamp === 'string' && stamp.trim() ? stamp.trim() : undefined)
    try {
      revalidateTag('products', { expire: 0 })
    } catch {
      // No Next request context: nothing to revalidate.
    }
    return json(result)
  },
}
