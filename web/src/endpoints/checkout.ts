import { after } from 'next/server'
import type { Endpoint, PayloadRequest } from 'payload'
import { z } from 'zod'

import { normalizePhoneVN } from '@/lib/domain/phone'
import { computeTotals } from '@/lib/domain/totals'
import type { PaymentMethod } from '@/lib/domain/types'
import { notifyNewOrder } from '@/lib/notify/notifyNewOrder'
import type { Order } from '@/payload-types'
import { clientIp, rateLimited } from './rateLimit'
import { fieldErrorsOf, json, readJson, TEN_MIN_AGO, vietqrFor } from './shared'

const bodySchema = z.object({
  idempotencyKey: z.string().uuid('Khóa không hợp lệ'),
  customerName: z.string().trim().min(1, 'Vui lòng nhập họ tên').max(80, 'Tối đa 80 ký tự'),
  phone: z.string().min(1, 'Vui lòng nhập số điện thoại'),
  address: z.string().trim().max(300, 'Tối đa 300 ký tự').optional(),
  note: z.string().trim().max(500, 'Tối đa 500 ký tự').optional(),
  payment: z.enum(['cod', 'bank_transfer']),
  lines: z
    .array(
      z.object({
        productId: z.string().min(1),
        qty: z.number().int('Số lượng không hợp lệ').min(1, 'Tối thiểu 1').max(99, 'Tối đa 99'),
      }),
    )
    .min(1, 'Giỏ hàng trống')
    .max(50, 'Tối đa 50 dòng'),
  website: z.string().optional(),
})

const MAX_ORDERS_PER_PHONE = 5

type LineError = { productId: string; reason: 'not_found' | 'unavailable' | 'price_changed'; currentPrice?: number }

async function findByKey(req: PayloadRequest, key: string): Promise<Order | undefined> {
  const r = await req.payload.find({
    collection: 'orders',
    where: { idempotencyKey: { equals: key } },
    limit: 1,
    depth: 0,
    overrideAccess: true, // public endpoint: access is enforced by validation, not by user
  })
  return r.docs[0]
}

async function loadSettings(req: PayloadRequest) {
  return req.payload.findGlobal({ slug: 'site-settings', depth: 0, overrideAccess: true })
}

async function successBody(req: PayloadRequest, order: Order) {
  const settings = await loadSettings(req)
  const vietqrUrl = vietqrFor(settings.bank, { payment: order.payment, status: order.status, total: order.total ?? 0, code: order.code })
  return { code: order.code, total: order.total ?? 0, payment: order.payment, ...(vietqrUrl ? { vietqrUrl } : {}) }
}

export const checkoutEndpoint: Endpoint = {
  path: '/checkout',
  method: 'post',
  handler: async (req) => {
    const raw = await readJson(req)
    if (!raw || typeof raw !== 'object') return json({ error: 'bad_request' }, 400)
    if (typeof (raw as { website?: unknown }).website === 'string' && (raw as { website: string }).website.trim()) {
      return json({ error: 'bad_request' }, 400)
    }
    const parsed = bodySchema.safeParse(raw)
    const fieldErrors = parsed.success ? {} : fieldErrorsOf(parsed.error)
    const phone = parsed.success ? normalizePhoneVN(parsed.data.phone) : normalizePhoneVN(String((raw as { phone?: unknown }).phone ?? ''))
    if (!phone) fieldErrors.phone = 'Số điện thoại không hợp lệ'
    if (!parsed.success || !phone) return json({ fieldErrors }, 400)
    const body = parsed.data

    // Merge duplicate products, keeping first-seen order.
    const merged = new Map<string, number>()
    for (const l of body.lines) merged.set(l.productId, (merged.get(l.productId) ?? 0) + l.qty)
    if ([...merged.values()].some((q) => q > 99)) {
      return json({ fieldErrors: { lines: 'Số lượng mỗi sản phẩm tối đa 99' } }, 400)
    }

    const existing = await findByKey(req, body.idempotencyKey)
    if (existing) return json(await successBody(req, existing), 201)

    const recent = await req.payload.count({
      collection: 'orders',
      where: { and: [{ phone: { equals: phone } }, { createdAt: { greater_than: TEN_MIN_AGO() } }] },
      overrideAccess: true,
    })
    if (recent.totalDocs >= MAX_ORDERS_PER_PHONE) return json({ error: 'rate_limited' }, 429)

    if (await rateLimited(req, [{ kind: 'checkout', key: clientIp(req), max: 10 }])) {
      return json({ error: 'rate_limited' }, 429)
    }

    const numericIds = [...merged.keys()].filter((id) => /^\d{1,15}$/.test(id)).map(Number)
    const found = numericIds.length
      ? await req.payload.find({
          collection: 'products',
          where: { id: { in: numericIds } },
          limit: numericIds.length,
          pagination: false,
          depth: 0,
          overrideAccess: true, // price/stock come from the DB; drafts are filtered below
        })
      : { docs: [] }
    const byId = new Map(found.docs.map((p) => [String(p.id), p]))

    const lineErrors: LineError[] = []
    const lines: { product: number; nameSnapshot: string; unitPrice: number; qty: number }[] = []
    for (const [productId, qty] of merged) {
      const p = byId.get(productId)
      if (!p) {
        lineErrors.push({ productId, reason: 'not_found' })
        continue
      }
      if (p.status !== 'published' || (p.isSample && process.env.SHOW_SAMPLE !== '1')) {
        lineErrors.push({ productId, reason: 'unavailable' })
        continue
      }
      const unitPrice = p.contactForPrice || p.price == null ? 0 : p.price
      lines.push({ product: p.id, nameSnapshot: p.name, unitPrice, qty })
    }
    if (lineErrors.length) return json({ lineErrors }, 400)

    const { subtotal, total } = computeTotals(lines)
    let order: Order
    try {
      order = await req.payload.create({
        collection: 'orders',
        data: {
          source: 'web',
          status: 'new',
          customerName: body.customerName,
          phone,
          address: body.address || undefined,
          note: body.note || undefined,
          payment: body.payment as PaymentMethod,
          lines,
          subtotal,
          total,
          idempotencyKey: body.idempotencyKey,
        } as never,
        depth: 0,
        overrideAccess: true, // public endpoint; input was validated above
      })
    } catch (e) {
      // A concurrent request with the same key won the unique index: return its order.
      const winner = await findByKey(req, body.idempotencyKey)
      if (winner) return json(await successBody(req, winner), 201)
      req.payload.logger.error({ err: e instanceof Error ? e.message : 'unknown' }, 'checkout create failed')
      return json({ error: 'internal' }, 500)
    }

    // The create above has committed; tell the shop after the customer has their answer (Zalo may take up to 8s).
    const settings = await loadSettings(req)
    const notice = { id: order.id, code: order.code, total: order.total ?? total, payment: order.payment, customerName: order.customerName, phone: order.phone ?? phone, lines }
    after(() => notifyNewOrder(notice, settings, req.payload))
    return json(await successBody(req, order), 201)
  },
}
