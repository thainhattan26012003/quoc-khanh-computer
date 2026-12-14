import { sql } from '@payloadcms/db-postgres/drizzle'
import { ValidationError, type CollectionAfterChangeHook, type CollectionBeforeChangeHook, type CollectionBeforeOperationHook } from 'payload'

import { dbOf } from './adjustStock'

/**
 * Payload's update reads the row and then rewrites every column from that read, stockQty and soldCount
 * included. Locking the row before the read (this hook runs inside the update's transaction, ahead of it)
 * stops a sale that commits in between from being written back over.
 */
export const lockProductBeforeUpdate: CollectionBeforeOperationHook = async ({ args, operation, req }) => {
  const id = (args as { id?: number | string }).id
  if (operation === 'update' && id != null) {
    await (await dbOf(req)).execute(sql`SELECT 1 FROM products WHERE id = ${id} FOR UPDATE`)
  }
  return args
}

/** Manual stockQty edits need a reason. Order and Excel stock moves go through adjustStock and never reach these hooks. */
export const productStockBeforeChange: CollectionBeforeChangeHook = ({ data, originalDoc, operation, req }) => {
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
