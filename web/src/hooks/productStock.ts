import { ValidationError, type CollectionAfterChangeHook, type CollectionBeforeChangeHook } from 'payload'

import { recordMovements } from '@/lib/inventory/ledger'

/**
 * stockQty moves only through the stock ledger (recordMovements: vouchers, orders, Excel), never through a product update.
 * Field access already drops staff input, so this catches server code writing it with overrideAccess.
 */
export const productStockBeforeChange: CollectionBeforeChangeHook = ({ data, originalDoc, operation }) => {
  if (operation === 'update' && typeof data.stockQty === 'number' && data.stockQty !== originalDoc?.stockQty) {
    throw new ValidationError({ errors: [{ message: 'Tồn kho chỉ đổi qua phiếu kho', path: 'stockQty' }] })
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
