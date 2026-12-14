import { after } from 'next/server'
import type { Endpoint } from 'payload'
import { z } from 'zod'

import { normalizePhoneVN } from '@/lib/domain/phone'
import { notifyNewInquiry } from '@/lib/notify/notifyNewOrder'
import { clientIp, rateLimited } from './rateLimit'
import { fieldErrorsOf, json, readJson } from './shared'

const schema = z.object({
  type: z.enum(['build', 'quote']),
  customerName: z.string().trim().min(1, 'Vui lòng nhập họ tên').max(80, 'Tối đa 80 ký tự'),
  phone: z.string().min(1, 'Vui lòng nhập số điện thoại'),
  budget: z.number().int().min(0).max(10_000_000_000).optional(),
  needs: z.string().trim().max(1000, 'Tối đa 1000 ký tự').optional(),
  items: z.string().trim().max(1000, 'Tối đa 1000 ký tự').optional(),
  website: z.string().optional(),
})

export const inquiryEndpoint: Endpoint = {
  path: '/submit',
  method: 'post',
  handler: async (req) => {
    const raw = await readJson(req)
    if (!raw || typeof raw !== 'object') return json({ error: 'bad_request' }, 400)
    if (typeof (raw as { website?: unknown }).website === 'string' && (raw as { website: string }).website.trim()) {
      return json({ error: 'bad_request' }, 400)
    }
    const parsed = schema.safeParse(raw)
    const fieldErrors = parsed.success ? {} : fieldErrorsOf(parsed.error)
    const phone = normalizePhoneVN(String((raw as { phone?: unknown }).phone ?? ''))
    if (!phone) fieldErrors.phone = 'Số điện thoại không hợp lệ'
    if (!parsed.success || !phone) return json({ fieldErrors }, 400)
    const { website: _hp, ...data } = parsed.data

    if (
      await rateLimited(req, [
        { kind: 'inquiry', key: clientIp(req), max: 5 },
        { kind: 'inquiry', key: `phone:${phone}`, max: 3 },
      ])
    ) {
      return json({ error: 'rate_limited' }, 429)
    }

    // overrideAccess: REST create on inquiries is staff-only; this public endpoint validated the body above.
    const doc = await req.payload.create({
      collection: 'inquiries',
      data: { ...data, phone },
      depth: 0,
      overrideAccess: true,
    })
    const settings = await req.payload.findGlobal({ slug: 'site-settings', depth: 0, overrideAccess: true })
    after(() => notifyNewInquiry({ ...data, phone, id: doc.id }, settings, req.payload))
    return json({ ok: true }, 201)
  },
}
