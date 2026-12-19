import { ValidationError, type CollectionAfterChangeHook, type CollectionBeforeChangeHook } from 'payload'

/**
 * stockQty moves only through the stock ledger (vouchers, orders, Excel via adjustStock), never through a product update.
 * Field access already drops staff input, so this catches server code writing it with overrideAccess.
 */
export const productStockBeforeChange: CollectionBeforeChangeHook = ({ data, originalDoc, operation }) => {
  if (operation === 'update' && typeof data.stockQty === 'number' && data.stockQty !== originalDoc?.stockQty) {
    throw new ValidationError({ errors: [{ message: 'Tồn kho chỉ đổi qua phiếu kho', path: 'stockQty' }] })
  }
  return data
}

/** A product created with stock (seed, Excel create, scripts) gets the matching first ledger row. */
export const productStockAfterChange: CollectionAfterChangeHook = async ({ doc, operation, req }) => {
  if (operation !== 'create' || !doc.stockQty) return doc
  await req.payload.create({
    collection: 'stock-movements',
    data: {
      product: doc.id,
      qtyChange: doc.stockQty,
      reason: 'manual_adjust',
      note: 'Tồn ban đầu',
      occurredAt: new Date().toISOString(),
      user: req.user?.collection === 'users' ? req.user.id : undefined,
    },
    req,
    overrideAccess: true,
  })
  return doc
}
