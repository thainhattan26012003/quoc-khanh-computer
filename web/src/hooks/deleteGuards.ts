import { APIError, type CollectionBeforeDeleteHook } from 'payload'

// APIError keeps its message (ValidationError would collapse to "field is invalid: id").
const refuse = (message: string) => new APIError(message, 400, undefined, true)

/**
 * An order may be deleted only while it is new or cancelled AND it never moved stock. An order is the issuing
 * voucher of its sales: once it has a ledger row (even a sale later restored by a cancel), deleting it would
 * null `order_id` on those rows (FK ON DELETE SET NULL), and a later re-cost would price the restore at the
 * moving average instead of what the order sold at (spec "Quy tắc tính giá trị" rule 3).
 * Local-API wipes of the test DB set context.skipOrderGuard.
 */
export const orderBeforeDelete: CollectionBeforeDeleteHook = async ({ id, req }) => {
  if (req.context?.skipOrderGuard) return
  const order = await req.payload.findByID({ collection: 'orders', id, depth: 0, req, overrideAccess: true })
  if (order.status !== 'new' && order.status !== 'cancelled') {
    throw refuse('Không thể xóa đơn đã chốt hoặc còn trừ kho. Hãy dùng "Hủy đơn" để hoàn kho trước.')
  }
  // Any row counts, cancelled or not: the ledger is kept as written.
  const moves = await req.payload.count({ collection: 'stock-movements', where: { order: { equals: id } }, req, overrideAccess: true })
  if (moves.totalDocs > 0) throw refuse('Đơn đã từng trừ kho, không xóa được. Đơn hủy vẫn được giữ trong sổ kho.')
  // A customer-return voucher names its order, drafts included: the delete would blank it (FK SET NULL) and, racing a
  // post of that voucher, the two lock the voucher and order rows in opposite orders.
  const vouchers = await req.payload.count({ collection: 'inventory-vouchers', where: { order: { equals: id } }, req, overrideAccess: true })
  if (vouchers.totalDocs > 0) throw refuse('Đơn đang có trong phiếu kho (khách trả hàng), không xóa được.')
}

/** Products with stock-ledger or order history cannot be deleted (the DB would fail with a raw NOT NULL error). */
export const productBeforeDelete: CollectionBeforeDeleteHook = async ({ id, req }) => {
  if (req.context?.skipProductGuard) return
  const [moves, lines] = await Promise.all([
    req.payload.count({ collection: 'stock-movements', where: { product: { equals: id } }, req, overrideAccess: true }),
    req.payload.count({ collection: 'orders', where: { 'lines.product': { equals: id } }, req, overrideAccess: true }),
  ])
  if (moves.totalDocs > 0 || lines.totalDocs > 0) {
    throw refuse('Sản phẩm đã có lịch sử kho/đơn hàng, hãy chuyển sang Nháp thay vì xóa.')
  }
  // A voucher line names its product (NOT NULL), drafts included: deleting it would break the voucher.
  const vouchers = await req.payload.count({ collection: 'inventory-vouchers', where: { 'lines.product': { equals: id } }, req, overrideAccess: true })
  if (vouchers.totalDocs > 0) throw refuse('Sản phẩm đang có trong phiếu kho, không xóa được.')
}
