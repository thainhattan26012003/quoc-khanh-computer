import { sql } from '@payloadcms/db-postgres/drizzle'
import type { Payload, PayloadRequest } from 'payload'

import { TEN_MIN_AGO } from './shared'

export type RateKind = 'lookup' | 'checkout' | 'inquiry' | 'chat'

export function clientIp(req: PayloadRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
}

/**
 * DB-backed (serverless instances share no memory). Returns true when any check is over its
 * limit, and records nothing then; otherwise records one row per check and returns false.
 */
export async function rateLimited(
  req: PayloadRequest,
  checks: { kind: RateKind; key: string; max: number }[],
): Promise<boolean> {
  const since = TEN_MIN_AGO()
  for (const c of checks) {
    // overrideAccess: request-logs is closed to REST; only these public endpoints touch it.
    const used = await req.payload.count({
      collection: 'request-logs',
      where: { and: [{ kind: { equals: c.kind } }, { key: { equals: c.key } }, { createdAt: { greater_than: since } }] },
      overrideAccess: true,
    })
    if (used.totalDocs >= c.max) return true
  }
  for (const c of checks) {
    await req.payload.create({ collection: 'request-logs', data: { kind: c.kind, key: c.key }, overrideAccess: true })
  }
  if (Math.random() < PRUNE_CHANCE) await pruneRequestLogs(req.payload).catch(() => undefined)
  return false
}

/**
 * Như `rateLimited` nhưng chặt với request song song: ghi dòng của request này trước, rồi mới đếm; vượt `max` thì từ chối
 * (lần bị từ chối cũng được tính). Không có khoảng hở giữa đếm và ghi để một loạt request cùng lọt qua.
 */
export async function rateLimitedStrict(
  req: PayloadRequest,
  checks: { kind: RateKind; key: string; max: number }[],
): Promise<boolean> {
  for (const c of checks) {
    await req.payload.create({ collection: 'request-logs', data: { kind: c.kind, key: c.key }, overrideAccess: true })
  }
  const since = TEN_MIN_AGO()
  let over = false
  for (const c of checks) {
    const used = await req.payload.count({
      collection: 'request-logs',
      where: { and: [{ kind: { equals: c.kind } }, { key: { equals: c.key } }, { createdAt: { greater_than: since } }] },
      overrideAccess: true,
    })
    if (used.totalDocs > c.max) over = true
  }
  if (Math.random() < PRUNE_CHANCE) await pruneRequestLogs(req.payload).catch(() => undefined)
  return over
}

/** Roughly one write in 50 also clears out old rows, so the table stays small without a scheduled job. */
const PRUNE_CHANCE = 1 / 50

/** Counters only look back 10 minutes; anything older than a day is dead weight. Uses the created_at index. */
export async function pruneRequestLogs(payload: Payload) {
  const db = (payload.db as unknown as { drizzle: { execute: (q: unknown) => Promise<unknown> } }).drizzle
  await db.execute(sql`DELETE FROM request_logs WHERE created_at < now() - interval '1 day'`)
}
