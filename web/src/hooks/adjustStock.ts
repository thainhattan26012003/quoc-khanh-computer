import { sql } from '@payloadcms/db-postgres/drizzle'
import type { PayloadRequest } from 'payload'

import { revalidateProductTags } from './revalidateProduct'

type Exec = { execute: (q: unknown) => Promise<{ rows: Record<string, unknown>[] }> }

/** The drizzle handle of req's open transaction, or the pool when req has none. */
export async function dbOf(req: Pick<PayloadRequest, 'payload' | 'transactionID'>): Promise<Exec> {
  const db = req.payload.db as unknown as { drizzle: Exec; sessions?: Record<string, { db: Exec }> }
  const id = req.transactionID ? String(await req.transactionID) : undefined
  return (id && db.sessions?.[id]?.db) || db.drizzle
}

/**
 * Moves stock by `delta` in one atomic UPDATE so concurrent orders and imports add up instead of
 * overwriting each other. Not payload.update: its upsert rewrites the primary key, which needs a
 * FOR UPDATE row lock and deadlocks against the key-share locks that order lines hold on the product.
 * `sale: true` mirrors the delta into soldCount (a sale of 2 is delta -2, soldCount +2).
 * Callers moving several products must go in ascending id order so two transactions never wait on each other.
 */
export async function adjustStock(req: PayloadRequest, productId: number, delta: number, opts: { sale: boolean }) {
  const db = await dbOf(req)
  const sold = opts.sale ? delta : 0
  const res = await db.execute(sql`
    UPDATE products
    SET stock_qty = stock_qty + ${delta}, sold_count = GREATEST(0, sold_count - ${sold}), updated_at = now()
    WHERE id = ${productId}
    RETURNING slug`)
  if (!res.rows.length) throw new Error(`Không tìm thấy sản phẩm #${productId}`)
  if (!req.context?.skipRevalidate) revalidateProductTags([res.rows[0].slug as string | null])
}
