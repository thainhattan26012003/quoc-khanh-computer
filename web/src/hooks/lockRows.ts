import { sql } from '@payloadcms/db-postgres/drizzle'
import type { CollectionBeforeOperationHook, PayloadRequest, Where } from 'payload'

import { dbOf } from './adjustStock'

/**
 * Payload's update reads each row and then rewrites every column from that read, and a delete runs its
 * guards on a read too. This hook runs inside the operation's transaction ahead of that read and locks the
 * rows (ascending id), so whatever committed in between (a sale, a status change, another staff edit) is
 * what gets read, not written back over or deleted from under it.
 * Covers single (by id) and bulk (by where) updates and deletes; a bulk operation is narrowed to the rows
 * it locked, so a row that starts matching later is left for the next run instead of going unlocked.
 */
async function lock(req: PayloadRequest, table: string, ids: (number | string)[]) {
  await (await dbOf(req)).execute(sql`SELECT 1 FROM ${sql.raw(table)} WHERE id IN ${ids} ORDER BY id FOR UPDATE`)
}

export function lockRowsBeforeWrite(table: 'orders' | 'products'): CollectionBeforeOperationHook {
  return async ({ args, collection, operation, req }) => {
    if (operation !== 'update' && operation !== 'delete') return args
    const { id, where } = args as { id?: number | string; where?: Where }
    if (id != null) {
      await lock(req, table, [id])
      return args
    }
    if (!where) return args
    const found = await req.payload.find({ collection: collection.slug, where, select: {}, pagination: false, depth: 0, req, overrideAccess: true })
    const ids = found.docs.map((d) => d.id)
    if (!ids.length) return args
    await lock(req, table, ids)
    return { ...args, where: { and: [where, { id: { in: ids } }] } }
  }
}
