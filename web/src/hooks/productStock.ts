import { ValidationError, type CollectionAfterChangeHook, type CollectionBeforeChangeHook } from 'payload'

import { recordMovements } from '@/lib/inventory/ledger'

/** Numbers the stock ledger owns: written by recordMovements (raw SQL), never through a product write. */
const LEDGER_FIELDS = [
  ['stockQty', 'Tồn kho chỉ đổi qua phiếu kho'],
  ['avgCost', 'Giá vốn chỉ đổi qua phiếu kho'],
  ['stockValue', 'Giá trị tồn chỉ đổi qua phiếu kho'],
] as const

/**
 * stockQty, avgCost and stockValue move only through the stock ledger (vouchers, orders, Excel), never through a
 * product write. Field access already drops staff input, so this catches server code writing them with overrideAccess.
 * A new product may carry a stock (the ledger books it as an opening row) but no cost: the opening voucher sets that.
 */
export const productStockBeforeChange: CollectionBeforeChangeHook = ({ data, originalDoc, operation }) => {
  for (const [field, message] of LEDGER_FIELDS) {
    const v = data[field]
    if (typeof v !== 'number') continue
    const refused = operation === 'update' ? v !== originalDoc?.[field] : field !== 'stockQty' && v !== 0
    if (refused) throw new ValidationError({ errors: [{ message, path: field }] })
  }
  return data
}

/**
 * A product created with stock (seed, Excel create, scripts) gets the matching opening row. Its cost is unknown,
 * so the row is costed at 0 and marked costMissing until a real opening voucher (DK) sets it.
 */
export const productStockAfterChange: CollectionAfterChangeHook = async ({ doc, operation, req }) => {
  if (operation !== 'create' || !doc.stockQty) return doc
  await recordMovements(req, [
    { product: doc.id, kind: 'opening', targetQty: doc.stockQty, unitCost: 0, note: 'Tồn ban đầu', occurredAt: new Date().toISOString() },
  ])
  return doc
}
