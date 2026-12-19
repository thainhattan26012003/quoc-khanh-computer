import { APIError, type Endpoint, type PayloadRequest } from 'payload'

import { InventoryError } from '@/lib/inventory/errors'
import { cancelVoucher, copyVoucher, postVoucher } from '@/lib/inventory/vouchers'
import { json, readJson } from './shared'

/**
 * Runs a voucher action for staff. A refusal the user can act on (InventoryError, a missing voucher) answers
 * `{ error }` with its status; anything else is a bug and goes to Payload's error handler.
 */
async function voucherAction(req: PayloadRequest, action: (id: number) => Promise<unknown>): Promise<Response> {
  if (!req.user) return json({ error: 'unauthorized' }, 401)
  const id = Number(req.routeParams?.id)
  if (!Number.isInteger(id) || id <= 0) return json({ error: 'Mã phiếu không hợp lệ' }, 400)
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
