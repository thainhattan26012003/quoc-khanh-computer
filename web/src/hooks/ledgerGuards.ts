import { APIError, type CollectionBeforeChangeHook, type CollectionBeforeDeleteHook } from 'payload'

const APPEND_ONLY = 'Sổ kho chỉ ghi thêm, không sửa hay xóa dòng. Muốn sửa thì hủy phiếu (ghi dòng đảo) rồi lập phiếu mới.'

/**
 * Ledger rows are accounting records (Luật Kế toán Điều 27.4): created by the ledger service, never edited.
 * A hook, not access: the Local API skips access and server code runs with overrideAccess. The service writes its
 * re-costing with raw SQL; a Payload update it makes must say so with `context.ledgerService`.
 */
export const ledgerBeforeChange: CollectionBeforeChangeHook = ({ data, operation, req }) => {
  if (operation === 'update' && req.context?.ledgerService !== true) throw new APIError(APPEND_ONLY, 400, undefined, true)
  return data
}

/** Only the sample-data purge deletes ledger rows (rows of sample products, never real stock). */
export const ledgerBeforeDelete: CollectionBeforeDeleteHook = ({ req }) => {
  if (req.context?.purgeSample !== true) throw new APIError(APPEND_ONLY, 400, undefined, true)
}
