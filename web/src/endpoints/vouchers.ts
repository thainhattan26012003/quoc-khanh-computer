import ExcelJS from 'exceljs'
import { APIError, type Endpoint, type PayloadRequest } from 'payload'

import { cellValue } from '@/lib/excel/cell'
import { unescapeCell } from '@/lib/excel/rowToProduct'
import { openingTemplate, parseVoucherSheet, stocktakeTemplate, type SheetError, type SheetType } from '@/lib/excel/voucherSheets'
import { InventoryError } from '@/lib/inventory/errors'
import { cancelVoucher, copyVoucher, postVoucher } from '@/lib/inventory/vouchers'
import { vnDay } from '@/lib/inventory/voucherTypes'
import { json, readJson } from './shared'

/**
 * Runs a voucher action for staff. A refusal the user can act on (InventoryError, a missing voucher) answers
 * `{ error }` with its status; anything else is a bug and goes to Payload's error handler.
 */
async function voucherAction(req: PayloadRequest, action: (id: number) => Promise<unknown>): Promise<Response> {
  if (!req.user) return json({ error: 'unauthorized' }, 401)
  // Same bound as the print pages: an id past int4 would reach Postgres and come back as a 500.
  const raw = String(req.routeParams?.id ?? '')
  if (!/^\d{1,9}$/.test(raw) || Number(raw) <= 0) return json({ error: 'Mã phiếu không hợp lệ' }, 400)
  const id = Number(raw)
  try {
    return json(await action(id))
  } catch (e) {
    if (e instanceof InventoryError) return json({ error: e.message }, e.status)
    if (e instanceof APIError && e.status === 404) return json({ error: 'Không tìm thấy phiếu' }, 404)
    throw e
  }
}

/** `POST /api/inventory-vouchers/:id/post` → `{ code }`. */
export const voucherPostEndpoint: Endpoint = {
  path: '/:id/post',
  method: 'post',
  handler: (req) => voucherAction(req, (id) => postVoucher(req, id)),
}

/** `POST /api/inventory-vouchers/:id/cancel` with `{ reason }` → `{ ok: true }`. */
export const voucherCancelEndpoint: Endpoint = {
  path: '/:id/cancel',
  method: 'post',
  handler: (req) =>
    voucherAction(req, async (id) => {
      const body = (await readJson(req)) as { reason?: unknown } | undefined
      await cancelVoucher(req, id, typeof body?.reason === 'string' ? body.reason : '')
      return { ok: true }
    }),
}

/** `POST /api/inventory-vouchers/:id/copy` → `{ id }` of the new draft. */
export const voucherCopyEndpoint: Endpoint = {
  path: '/:id/copy',
  method: 'post',
  handler: (req) => voucherAction(req, (id) => copyVoucher(req, id)),
}

const MAX_BYTES = 5 * 1024 * 1024
const MAX_ROWS = 3000
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const FILES: Record<SheetType, string> = { opening: 'ton-dau-ky-mau.xlsx', stocktake: 'kiem-ke-mau.xlsx' }

/** SKU → worksheet row (lines are unique per SKU once parsed), to point an unknown-SKU error at its row. */
function skuRows(ws: ExcelJS.Worksheet): Map<string, number> {
  let col = 0
  ws.getRow(1).eachCell((cell, c) => {
    if (String(cellValue(cell.value) ?? '').trim() === 'SKU') col = c
  })
  const rows = new Map<string, number>()
  for (let r = 2; r <= ws.rowCount && col; r++) {
    const v = cellValue(ws.getRow(r).getCell(col).value)
    if (v !== undefined) rows.set(unescapeCell(String(v).trim()), r)
  }
  return rows
}

const sheetType = (v: unknown): SheetType | null => (v === 'opening' || v === 'stocktake' ? v : null)

/** `GET /api/inventory-vouchers/template?type=opening|stocktake` → the xlsx to fill in. */
export const voucherTemplateEndpoint: Endpoint = {
  path: '/template',
  method: 'get',
  handler: async (req) => {
    if (!req.user) return json({ error: 'unauthorized' }, 401)
    const type = sheetType(req.query?.type)
    if (!type) return json({ error: 'bad_request', message: 'type phải là opening hoặc stocktake' }, 400)
    const { docs } = await req.payload.find({
      collection: 'products',
      limit: 0,
      pagination: false,
      depth: 0,
      sort: 'sku',
      select: { sku: true, name: true, stockQty: true },
      overrideAccess: true,
    })
    const rows = docs.map((p) => ({ sku: p.sku, name: p.name, stockQty: p.stockQty ?? 0 }))
    const wb = type === 'opening' ? openingTemplate(rows) : stocktakeTemplate(rows)
    const buf = await wb.xlsx.writeBuffer()
    return new Response(buf as ArrayBuffer, {
      status: 200,
      headers: {
        'Content-Type': XLSX,
        'Content-Disposition': `attachment; filename="${FILES[type]}"`,
        'Cache-Control': 'no-store',
      },
    })
  },
}

/**
 * `POST /api/inventory-vouchers/import` (form `file`, `type`) → a draft opening (DK) or stocktake (KK) voucher
 * `{ id, lines }`. Any error, an unknown SKU included, answers 400 `{ errors }` and creates nothing. Never posts.
 */
export const voucherImportEndpoint: Endpoint = {
  path: '/import',
  method: 'post',
  handler: async (req) => {
    if (!req.user) return json({ error: 'unauthorized' }, 401)
    let form: FormData
    try {
      form = await req.formData!()
    } catch {
      return json({ error: 'bad_request', message: 'Cần gửi form multipart có trường file và type' }, 400)
    }
    const type = sheetType(form.get('type'))
    if (!type) return json({ error: 'bad_request', message: 'type phải là opening hoặc stocktake' }, 400)
    const file = form.get('file')
    if (!(file instanceof File) || file.size === 0) return json({ error: 'bad_request', message: 'Chưa chọn file .xlsx' }, 400)
    if (file.size > MAX_BYTES) return json({ error: 'too_large', message: 'File quá 5MB' }, 413)

    const wb = new ExcelJS.Workbook()
    try {
      await wb.xlsx.load((await file.arrayBuffer()) as ArrayBuffer)
    } catch {
      return json({ error: 'bad_file', message: 'Không đọc được file, cần .xlsx' }, 400)
    }
    const ws = wb.worksheets[0]
    if (!ws) return json({ error: 'bad_file', message: 'File không có trang tính' }, 400)
    if (ws.rowCount > MAX_ROWS) return json({ error: 'too_large', message: `Tối đa ${MAX_ROWS} dòng` }, 413)

    const { lines, errors } = parseVoucherSheet(ws, type)
    const ids = new Map<string, number>()
    if (lines.length) {
      const { docs } = await req.payload.find({
        collection: 'products',
        where: { sku: { in: lines.map((l) => l.sku) } },
        limit: 0,
        pagination: false,
        depth: 0,
        select: { sku: true },
        overrideAccess: true,
      })
      for (const p of docs) ids.set(p.sku, p.id)
    }
    const all: SheetError[] = [...errors]
    const rowOfSku = skuRows(ws)
    for (const l of lines) {
      if (!ids.has(l.sku)) all.push({ row: rowOfSku.get(l.sku) ?? 1, message: `Không tìm thấy SKU ${l.sku}` })
    }
    if (!all.length && !lines.length) all.push({ row: 1, message: 'File không có dòng nào có số liệu' })
    if (all.length) return json({ errors: all.sort((a, b) => a.row - b.row) }, 400)

    const voucher = await req.payload.create({
      collection: 'inventory-vouchers',
      data: {
        type,
        status: 'draft',
        docDate: `${vnDay(new Date())}T12:00:00.000Z`,
        lines: lines.map((l) => ({ product: ids.get(l.sku) as number, qty: l.qty, ...(l.unitCost === undefined ? {} : { unitCost: l.unitCost }) })),
      },
      req,
      overrideAccess: true,
      depth: 0,
    })
    return json({ id: voucher.id, lines: lines.length })
  },
}
