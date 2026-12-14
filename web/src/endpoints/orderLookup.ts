import type { Endpoint } from 'payload'

import { normalizePhoneVN } from '@/lib/domain/phone'
import { clientIp, rateLimited } from './rateLimit'
import { json, vietqrFor } from './shared'

const MAX_LOOKUPS_PER_IP = 10

export const orderLookupEndpoint: Endpoint = {
  path: '/lookup',
  method: 'get',
  handler: async (req) => {
    if (await rateLimited(req, [{ kind: 'lookup', key: clientIp(req), max: MAX_LOOKUPS_PER_IP }])) {
      return json({ error: 'rate_limited' }, 429)
    }

    const phone = normalizePhoneVN(req.searchParams?.get('phone') ?? '')
    const code = (req.searchParams?.get('code') ?? '').trim().toUpperCase()
    if (!phone || !code) return json({ error: 'not_found' }, 404)

    const found = await req.payload.find({
      collection: 'orders',
      where: { and: [{ code: { equals: code } }, { phone: { equals: phone } }] },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    const o = found.docs[0]
    if (!o) return json({ error: 'not_found' }, 404)

    const settings = await req.payload.findGlobal({ slug: 'site-settings', depth: 0, overrideAccess: true })
    const total = o.total ?? 0
    const vietqrUrl = vietqrFor(settings.bank, { payment: o.payment, status: o.status, total, code: o.code })
    return json({
      code: o.code,
      status: o.status,
      payment: o.payment,
      lines: o.lines.map((l) => ({ name: l.nameSnapshot, qty: l.qty, unitPrice: l.unitPrice })),
      total,
      createdAt: o.createdAt,
      ...(vietqrUrl ? { vietqrUrl } : {}),
    })
  },
}
