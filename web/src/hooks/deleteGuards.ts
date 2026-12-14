import { APIError, type CollectionBeforeDeleteHook } from 'payload'

// APIError keeps its message (ValidationError would collapse to "field is invalid: id").
const refuse = (message: string) => new APIError(message, 400, undefined, true)

/**
 * An order may be deleted only while it holds no stock: status new/cancelled AND ledger net 0.
 * Anything else must go through "Hủy đơn" so the ledger restores the stock first.
 * Local-API wipes of the test DB set context.skipOrderGuard.
 */
export const orderBeforeDelete: CollectionBeforeDeleteHook = async ({ id, req }) => {
  if (req.context?.skipOrderGuard) return
  const order = await req.payload.findByID({ collection: 'orders', id, depth: 0, req, overrideAccess: true })
  const moves = await req.payload.find({
    collection: 'stock-movements',
    where: { order: { equals: id } },
    pagination: false,
    depth: 0,
    req,
    overrideAccess: true,
  })
  const net = moves.docs.reduce((sum, m) => sum + m.qtyChange, 0)
  if ((order.status !== 'new' && order.status !== 'cancelled') || net !== 0) {
    throw refuse('Không thể xóa đơn đã chốt hoặc còn trừ kho. Hãy dùng "Hủy đơn" để hoàn kho trước.')
  }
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
}
