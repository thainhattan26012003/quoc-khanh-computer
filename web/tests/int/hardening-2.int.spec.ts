import { sql } from '@payloadcms/db-postgres/drizzle'
import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import config from '@/payload.config'
import { pruneRequestLogs } from '@/endpoints/rateLimit'
import { notifyNewOrder } from '@/lib/notify/notifyNewOrder'
import type { User } from '@/payload-types'

const scheduled: (() => unknown)[] = []
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: (task: () => unknown) => {
    scheduled.push(task)
  },
}))

let writeFinished = false
const revalidations: { tag: string; writeFinished: boolean }[] = []
vi.mock('next/cache', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/cache')>()),
  revalidateTag: (tag: string) => {
    revalidations.push({ tag, writeFinished })
  },
}))

let payload: Payload
let staff: User
const run = Date.now().toString(36)
let seq = 0

const product = (stockQty: number) =>
  payload.create({
    collection: 'products',
    data: { name: `H2 ${run}-${seq++}`, sku: `H2-${run}-${seq++}`, price: 100000, status: 'published', stockQty } as never,
    overrideAccess: true,
    context: { skipRevalidate: true },
  })
const line = (id: number, qty: number) => ({ product: id, nameSnapshot: 'x', unitPrice: 100000, qty })
const runScheduled = async () => {
  for (const task of scheduled.splice(0)) await task()
}

describe('hardening, second pass', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    staff = await payload.create({ collection: 'users', data: { email: `h2-${run}@test.local`, password: 'Passw0rd!x', name: 'H2' } })
  })
  beforeEach(async () => {
    await runScheduled()
    revalidations.length = 0
    writeFinished = false
    process.env.ZALO_BOT_TOKEN = 'test-token'
    process.env.ZALO_BOT_CHAT_ID = '1'
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }))))
  })
  afterAll(() => {
    vi.unstubAllGlobals()
    delete process.env.ZALO_BOT_TOKEN
    delete process.env.ZALO_BOT_CHAT_ID
  })

  it('page caches are cleared only after the write has committed', async () => {
    const p = await product(5)
    const o = await payload.create({ collection: 'orders', data: { source: 'store', customerName: 'K', payment: 'cod', lines: [line(p.id, 1)] } as never, overrideAccess: true })
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'confirmed' }, overrideAccess: true })
    await payload.update({ collection: 'products', id: p.id, data: { price: 90000 }, overrideAccess: true })
    writeFinished = true
    await runScheduled()
    expect(revalidations.map((r) => r.tag)).toEqual(expect.arrayContaining(['products', `product:${p.slug}`]))
    expect(revalidations.filter((r) => !r.writeFinished)).toEqual([])
  })

  it('a staff save of an order with a stale notify status keeps the recorded one', async () => {
    const p = await product(5)
    const o = await payload.create({ collection: 'orders', data: { source: 'store', customerName: 'K', payment: 'cod', lines: [line(p.id, 1)] } as never, overrideAccess: true })
    await notifyNewOrder({ id: o.id, code: o.code, total: 100000, payment: 'cod', customerName: 'K', phone: '0912345678', lines: [{ nameSnapshot: 'x', qty: 1, unitPrice: 100000 }] }, {}, payload)
    await payload.update({ collection: 'orders', id: o.id, data: { note: 'sửa', notifyStatus: 'pending' }, overrideAccess: false, user: staff })
    const after = await payload.findByID({ collection: 'orders', id: o.id, overrideAccess: true, depth: 0 })
    expect(after.note).toBe('sửa')
    expect(after.notifyStatus).toBe('zalo_ok')
  })

  it('bulk product edits racing orders that list the same products in the other order never deadlock', async () => {
    for (let i = 0; i < 12; i++) {
      const a = await product(50)
      const b = await product(50)
      const [bulk] = await Promise.all([
        payload.update({ collection: 'products', where: { id: { in: [a.id, b.id] } }, data: { price: 90000 + i }, overrideAccess: true, context: { skipRevalidate: true } }),
        payload.create({ collection: 'orders', data: { source: 'store', status: 'confirmed', customerName: 'K', payment: 'cod', lines: [line(b.id, 1), line(a.id, 1)] } as never, overrideAccess: true }),
      ])
      expect(bulk.errors).toEqual([])
      expect((await payload.findByID({ collection: 'products', id: a.id, overrideAccess: true })).stockQty).toBe(49)
    }
  })

  it('a bulk confirm of several orders racing a single confirm never deadlocks', async () => {
    for (let i = 0; i < 20; i++) {
      const a = await product(50)
      const b = await product(50)
      const mk = (lines: ReturnType<typeof line>[]) =>
        payload.create({ collection: 'orders', data: { source: 'store', customerName: 'K', payment: 'cod', lines } as never, overrideAccess: true })
      const [o1, o2, o3] = await Promise.all([mk([line(b.id, 1)]), mk([line(a.id, 1)]), mk([line(a.id, 1), line(b.id, 1)])])
      const [bulk] = await Promise.all([
        payload.update({ collection: 'orders', where: { id: { in: [o1.id, o2.id] } }, data: { status: 'confirmed' }, overrideAccess: true }),
        payload.update({ collection: 'orders', id: o3.id, data: { status: 'confirmed' }, overrideAccess: true }),
      ])
      expect(bulk.errors).toEqual([])
      expect((await payload.findByID({ collection: 'products', id: a.id, overrideAccess: true })).stockQty).toBe(48)
    }
  })

  it('rate-limit rows older than a day are pruned and recent ones kept', async () => {
    const key = `prune-${run}`
    const old = await payload.create({ collection: 'request-logs', data: { kind: 'lookup', key }, overrideAccess: true })
    const recent = await payload.create({ collection: 'request-logs', data: { kind: 'lookup', key }, overrideAccess: true })
    const db = (payload.db as unknown as { drizzle: { execute: (q: unknown) => Promise<unknown> } }).drizzle
    await db.execute(sql`UPDATE request_logs SET created_at = now() - interval '25 hours' WHERE id = ${old.id}`)
    await pruneRequestLogs(payload)
    const left = await payload.find({ collection: 'request-logs', where: { key: { equals: key } }, overrideAccess: true })
    expect(left.docs.map((d) => d.id)).toEqual([recent.id])
  })
})
