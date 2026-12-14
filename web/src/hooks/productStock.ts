import { ValidationError, type CollectionAfterChangeHook, type CollectionBeforeChangeHook } from 'payload'

/** Manual stockQty edits need a reason; order-driven changes set context.stockFromOrder and skip this. */
export const productStockBeforeChange: CollectionBeforeChangeHook = ({ data, originalDoc, operation, req }) => {
  if (req.context?.stockFromOrder) return data
  if (operation === 'update' && typeof data.stockQty === 'number' && data.stockQty !== originalDoc?.stockQty) {
    if (!data.stockNote?.trim()) {
      throw new ValidationError({ errors: [{ message: "Tồn kho đã thay đổi so với lúc bạn mở trang hoặc bạn đang sửa tồn kho. Hãy tải lại trang; nếu chủ động điều chỉnh tồn, ghi lý do vào ô 'Lý do sửa tồn'.", path: 'stockNote' }] })
    }
    // stockNote is virtual (not stored), so hand it to afterChange.
    req.context.stockNote = data.stockNote.trim()
  }
  return data
}

export const productStockAfterChange: CollectionAfterChangeHook = async ({ doc, previousDoc, operation, req }) => {
  if (req.context?.stockFromOrder) return doc
  const before = operation === 'create' ? 0 : (previousDoc?.stockQty ?? 0)
  const delta = (doc.stockQty ?? 0) - before
  if (delta === 0) return doc
  const note = operation === 'create' ? 'Tồn ban đầu' : (req.context.stockNote as string | undefined)
  delete req.context.stockNote
  await req.payload.create({
    collection: 'stock-movements',
    data: {
      product: doc.id,
      qtyChange: delta,
      reason: 'manual_adjust',
      note,
      user: req.user?.collection === 'users' ? req.user.id : undefined,
    },
    req,
    overrideAccess: true,
  })
  return doc
}
