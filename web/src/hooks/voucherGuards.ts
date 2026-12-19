import { APIError, ValidationError, type CollectionBeforeChangeHook, type CollectionBeforeDeleteHook } from 'payload'

import { roundVnd } from '@/lib/inventory/valuation'
import { readVatRows, vatRateOn } from '@/lib/inventory/vat'
import { PRICED_TYPES, TAXED_TYPES, type VoucherType } from '@/lib/inventory/voucherTypes'

export const POSTED_LOCKED = 'Phiếu đã ghi sổ, không sửa được. Hủy phiếu rồi chép thành phiếu mới.'

type Line = { id?: string; product?: number | { id: number } | null; qty?: number | null; unitCost?: number | null; vatRate?: number | null }

const idOf = (ref: Line['product']) => (ref && typeof ref === 'object' ? ref.id : ref)
const fail = (path: string, message: string) => new ValidationError({ errors: [{ message, path }] })

/**
 * Only drafts change. Posting and cancelling go through the voucher service, which marks its writes with
 * `context.voucherService`. A hook, not access: the Local API skips access, and server code runs with overrideAccess.
 * The row lock taken in beforeOperation makes `originalDoc` the committed state, so a concurrent post is seen here.
 */
export const voucherBeforeChange: CollectionBeforeChangeHook = async ({ data, originalDoc, operation, req }) => {
  if (req.context?.voucherService !== true) {
    if (operation === 'update' && originalDoc?.status !== 'draft') throw fail('status', POSTED_LOCKED)
    if ((data.status ?? 'draft') !== 'draft') throw fail('status', 'Trạng thái phiếu chỉ đổi khi ghi sổ hoặc hủy phiếu')
  }

  const type = data.type as VoucherType
  const lines = (Array.isArray(data.lines) ? data.lines : []) as Line[]
  const taxed = TAXED_TYPES.includes(type)
  const priced = PRICED_TYPES.includes(type)

  // An empty line rate is filled once: the product's rate, else the default table on the voucher date.
  const blank = taxed ? lines.filter((l) => l.vatRate == null) : []
  if (blank.length) {
    const ids = [...new Set(blank.map((l) => idOf(l.product)).filter((id): id is number => id != null))]
    const found = await req.payload.find({ collection: 'products', where: { id: { in: ids } }, select: { vatRate: true }, depth: 0, pagination: false, req, overrideAccess: true })
    const productRate = new Map(found.docs.map((p) => [p.id, p.vatRate]))
    // Collection hooks run before field validation: an unparsable docDate is rejected there, not thrown here.
    const docDate = new Date(data.docDate ?? Date.now())
    const fallback = vatRateOn(await readVatRows(req), Number.isNaN(docDate.getTime()) ? new Date() : docDate)
    for (const l of blank) l.vatRate = productRate.get(idOf(l.product) as number) ?? fallback
  }

  // Money is whole đồng: each line rounds, then VAT rounds once per rate (as on a VAT invoice).
  let amount = 0
  const byRate = new Map<number, number>()
  for (const l of lines) {
    const lineAmount = priced ? roundVnd((l.qty ?? 0) * (l.unitCost ?? 0)) : 0
    amount += lineAmount
    if (taxed && l.vatRate != null) byRate.set(l.vatRate, (byRate.get(l.vatRate) ?? 0) + lineAmount)
  }
  let vatAmount = 0
  for (const [rate, base] of byRate) vatAmount += roundVnd((base * rate) / 100)
  data.amount = amount
  data.vatAmount = vatAmount
  data.total = amount + vatAmount
  return data
}

/** Posted and cancelled vouchers are accounting records (Luật Kế toán Điều 27.4): never deleted, not even with overrideAccess. */
export const voucherBeforeDelete: CollectionBeforeDeleteHook = async ({ id, req }) => {
  const doc = await req.payload.findByID({ collection: 'inventory-vouchers', id, depth: 0, req, overrideAccess: true, select: { status: true } })
  if (doc.status !== 'draft') {
    throw new APIError('Phiếu đã ghi sổ hoặc đã hủy, không xóa được. Hủy phiếu nếu cần.', 400, undefined, true)
  }
}
