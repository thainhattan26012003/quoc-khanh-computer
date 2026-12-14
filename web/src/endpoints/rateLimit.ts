import type { PayloadRequest } from 'payload'

import { TEN_MIN_AGO } from './shared'

export type RateKind = 'lookup' | 'checkout' | 'inquiry'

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
  return false
}
