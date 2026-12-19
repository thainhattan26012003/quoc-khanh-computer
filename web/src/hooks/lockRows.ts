import { sql } from '@payloadcms/db-postgres/drizzle'
import type { CollectionBeforeOperationHook, PayloadRequest, Where } from 'payload'

import { dbOf } from '@/lib/inventory/ledger'

type Id = number | string
type LockedTable = 'orders' | 'products' | 'inventory_vouchers'

async function lock(req: PayloadRequest, table: LockedTable, ids: Id[], mode: 'UPDATE' | 'NO KEY UPDATE') {
  if (!ids.length) return
  await (await dbOf(req)).execute(sql`SELECT 1 FROM ${sql.raw(table)} WHERE id IN ${ids} ORDER BY id FOR ${sql.raw(mode)}`)
}

/** Products an order write can move stock on: the lines saved on those orders and the lines being written. */
async function productsOfOrders(req: PayloadRequest, orderIds: Id[], data: unknown): Promise<number[]> {
  const ids = new Set<number>()
  for (const l of (data as { lines?: { product?: unknown }[] } | undefined)?.lines ?? []) {
    const ref = l.product && typeof l.product === 'object' ? (l.product as { id?: unknown }).id : l.product
    if (ref != null && Number.isInteger(Number(ref))) ids.add(Number(ref))
  }
  if (orderIds.length) {
    const res = await (await dbOf(req)).execute(sql`SELECT DISTINCT product_id FROM orders_lines WHERE _parent_id IN ${orderIds}`)
    for (const r of res.rows) ids.add(Number(r.product_id))
  }
  return [...ids]
}

/**
 * Takes a write's row locks up front, inside the operation's transaction and in ascending id order.
 *
 * Payload's update reads each row and then rewrites every column from that read, and a delete runs its
 * guards on a read too. Locking before that read means whatever committed in between (a sale, a status
 * change, another staff edit) is what gets read, not written back over or deleted from under it.
 * A bulk operation is narrowed to the rows it locked, so a row that starts matching later is left for
 * the next run instead of going unlocked.
 *
 * An order write also locks, before anything else, every product it can move stock on. Otherwise a bulk
 * confirm (several orders, one transaction) and a single confirm take the same products in different
 * orders and Postgres aborts one of them as a deadlock.
 */
export function lockRowsBeforeWrite(table: LockedTable): CollectionBeforeOperationHook {
  return async ({ args, collection, operation, req }) => {
    const { id, where, data } = args as { id?: Id; where?: Where; data?: unknown }
    if (operation === 'create') {
      if (table === 'orders') await lock(req, 'products', await productsOfOrders(req, [], data), 'NO KEY UPDATE')
      return args
    }
    if (operation !== 'update' && operation !== 'delete') return args

    let ids: Id[] = id != null ? [id] : []
    let narrowed = args
    if (id == null && where) {
      const found = await req.payload.find({ collection: collection.slug, where, select: {}, pagination: false, depth: 0, req, overrideAccess: true })
      ids = found.docs.map((d) => d.id)
      if (ids.length) narrowed = { ...args, where: { and: [where, { id: { in: ids } }] } }
    }
    await lock(req, table, ids, 'UPDATE')
    if (table === 'orders' && operation === 'update') {
      await lock(req, 'products', await productsOfOrders(req, ids, data), 'NO KEY UPDATE')
    }
    return narrowed
  }
}
