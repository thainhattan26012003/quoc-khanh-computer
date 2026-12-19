import { getPayload, type Payload, type Where } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { runCheckLaunch } from '@/lib/sample/checkLaunch'
import { runPurge } from '@/lib/sample/purge'
import { runSeed } from '@/lib/sample/seed'
import { postPurchase, type StaffUser } from '../helpers/inventory'

let payload: Payload
const run = Date.now().toString(36)

const count = async (collection: 'products' | 'categories' | 'brands' | 'posts' | 'pages', where: Where = {}) =>
  (await payload.count({ collection, where, overrideAccess: true })).totalDocs

describe('sample seed / purge / check', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    // Start from a clean slate for sample data (test DB only): other suites leave orders on sample products.
    const sampleIds = (await payload.find({ collection: 'products', where: { isSample: { equals: true } }, limit: 0, pagination: false, depth: 0, overrideAccess: true })).docs.map((d) => d.id)
    if (sampleIds.length) {
      await payload.delete({ collection: 'orders', where: { 'lines.product': { in: sampleIds } }, overrideAccess: true, context: { skipOrderGuard: true } } as never)
      // Posted vouchers are never deletable through Payload: test DB only, by SQL (their ledger rows go with the purge).
      await payload.db.pool.query('DELETE FROM inventory_vouchers WHERE id IN (SELECT _parent_id FROM inventory_vouchers_lines WHERE product_id = ANY($1::int[]))', [sampleIds])
    }
    await runPurge(payload, { log: () => {} })
  })

  afterAll(() => {
    delete process.env.SHOW_SAMPLE
  })

  it('seed creates ~300 sample products, is idempotent, purge removes them and leaves real ones', async () => {
    const real = await payload.create({
      collection: 'products',
      data: { name: `Hàng thật ${run}`, sku: `REAL-${run}`, price: 1000000, status: 'published', stockQty: 0 },
      overrideAccess: true,
    })
    const realBefore = await count('products', { isSample: { not_equals: true } })

    const r1 = await runSeed(payload, { log: () => {}, skipImages: true })
    expect(r1.productsCreated).toBeGreaterThanOrEqual(280)
    const samples = await count('products', { isSample: { equals: true } })
    expect(samples).toBe(r1.productsCreated)
    const catsBefore = await count('categories')
    const brandsBefore = await count('brands')
    expect(catsBefore).toBeGreaterThanOrEqual(32)

    const r2 = await runSeed(payload, { log: () => {}, skipImages: true })
    expect(r2.productsCreated).toBe(0)
    // R21: advice posts and policy pages are seeded once, as sample rows.
    expect(r1.postsCreated).toBe(3)
    expect(r1.pagesCreated).toBe(4)
    expect(r2.postsCreated + r2.pagesCreated).toBe(0)
    expect(await count('posts', { isSample: { equals: true }, status: { equals: 'published' } })).toBe(3)
    const policy = await payload.find({ collection: 'pages', where: { slug: { in: ['bao-hanh', 'doi-tra', 'giao-hang', 'bao-mat'] } }, overrideAccess: true })
    expect(policy.totalDocs).toBe(4)
    expect(JSON.stringify(policy.docs.map((d) => d.content))).toContain('[cần điền:')
    expect(await count('products', { isSample: { equals: true } })).toBe(samples)

    // leaf categories carry the filterDefinitions from the brief
    const lap = await payload.find({ collection: 'categories', where: { slug: { equals: 'laptop-gaming' } }, overrideAccess: true })
    expect(lap.docs[0].filterDefinitions?.map((d) => d.key)).toEqual(['cpu', 'ram', 'storage', 'screen'])

    process.env.SHOW_SAMPLE = '0'
    expect(await runCheckLaunch(payload)).toMatchObject({ code: 1 })
    const sampleOnly = (await runCheckLaunch(payload)).problems.join(' ')
    expect(sampleOnly).not.toMatch(/danh mục|hãng/)
    expect(sampleOnly).toMatch(/bài viết mẫu|bài viết/)
    expect(sampleOnly).toMatch(/trang mẫu|trang mẫu/)

    const p = await runPurge(payload, { log: () => {} })
    expect(p.refused).toBeUndefined()
    expect(await count('products', { isSample: { equals: true } })).toBe(0)
    expect(await count('posts', { isSample: { equals: true } })).toBe(0)
    expect(await count('pages', { isSample: { equals: true } })).toBe(0)
    expect(await count('products', { isSample: { not_equals: true } })).toBe(realBefore)
    // R14: categories and brands are real structure; purge never touches them.
    expect(await count('categories')).toBe(catsBefore)
    expect(await count('brands')).toBe(brandsBefore)
    const cat = await payload.find({ collection: 'categories', where: { slug: { equals: 'laptop-gaming' } }, overrideAccess: true })
    const realUnder = await payload.create({
      collection: 'products',
      data: { name: `Thật ${run}`, sku: `REAL2-${run}`, category: cat.docs[0].id, stockQty: 0, status: 'published' },
      overrideAccess: true,
    })
    expect((await payload.findByID({ collection: 'products', id: realUnder.id, depth: 1, overrideAccess: true })).category).toMatchObject({ slug: 'laptop-gaming' })
    await payload.delete({ collection: 'products', id: realUnder.id, overrideAccess: true })
    await payload.delete({ collection: 'products', id: real.id, overrideAccess: true })
  })

  it('check-launch exits 1 while sample rows remain and when SHOW_SAMPLE=1', async () => {
    await payload.create({
      collection: 'products',
      data: { name: `Mẫu ${run}`, sku: `SMP-${run}`, status: 'published', isSample: true, stockQty: 0 },
      overrideAccess: true,
    })
    const bad = await runCheckLaunch(payload)
    expect(bad.code).toBe(1)
    expect(bad.problems.join(' ')).toMatch(/mẫu/i)
    await runPurge(payload, { log: () => {} })

    process.env.SHOW_SAMPLE = '1'
    const showing = await runCheckLaunch(payload)
    expect(showing.code).toBe(1)
    expect(showing.problems.join(' ')).toMatch(/SHOW_SAMPLE/)
    delete process.env.SHOW_SAMPLE
  })

  it('check-launch flags missing site settings and env, and passes when complete', async () => {
    const saved = { t: process.env.ZALO_BOT_TOKEN, c: process.env.ZALO_BOT_CHAT_ID, u: process.env.NEXT_PUBLIC_SITE_URL }
    delete process.env.ZALO_BOT_TOKEN
    delete process.env.ZALO_BOT_CHAT_ID
    delete process.env.NEXT_PUBLIC_SITE_URL
    try {
      await payload.updateGlobal({
        slug: 'site-settings',
        data: { taxCode: '', zaloPhone: '', address: '', notifyEmail: null, bank: { bankId: '', accountNo: '', accountName: '' } },
        overrideAccess: true,
      })
      const res = await runCheckLaunch(payload)
      const text = res.problems.join(' ')
      for (const k of ['taxCode', 'zaloPhone', 'address', 'bank\\.bankId', 'bank\\.accountNo', 'bank\\.accountName', 'notifyEmail', 'ZALO_BOT_TOKEN', 'ZALO_BOT_CHAT_ID', 'NEXT_PUBLIC_SITE_URL']) {
        expect(text).toMatch(new RegExp(k))
      }

      await payload.updateGlobal({
        slug: 'site-settings',
        data: { taxCode: '0401234567', zaloPhone: '0905000000', address: 'Đà Nẵng', notifyEmail: 'chu@example.com', bank: { bankId: 'VCB', accountNo: '123456789', accountName: 'QUOC KHANH' } },
        overrideAccess: true,
      })
      process.env.ZALO_BOT_TOKEN = 'secret-token-value'
      process.env.ZALO_BOT_CHAT_ID = '12345'
      process.env.NEXT_PUBLIC_SITE_URL = 'not-a-url'
      const bad = await runCheckLaunch(payload)
      expect(bad.problems.join(' ')).toMatch(/NEXT_PUBLIC_SITE_URL/)
      expect(bad.problems.join(' ')).not.toContain('secret-token-value')
      process.env.NEXT_PUBLIC_SITE_URL = 'https://example.vn'
      expect((await runCheckLaunch(payload)).code).toBe(0)
    } finally {
      for (const [k, v] of [['ZALO_BOT_TOKEN', saved.t], ['ZALO_BOT_CHAT_ID', saved.c], ['NEXT_PUBLIC_SITE_URL', saved.u]] as const) {
        if (v === undefined) delete process.env[k]
        else process.env[k] = v
      }
    }
  })

  it('purge refuses when orders reference a sample product', async () => {
    await runSeed(payload, { log: () => {}, skipImages: true })
    const prod = (await payload.find({ collection: 'products', where: { isSample: { equals: true }, status: { equals: 'published' }, stockQty: { greater_than: 5 } }, limit: 1, overrideAccess: true })).docs[0]
    const order = await payload.create({
      collection: 'orders',
      data: {
        customerName: 'Khách', phone: '0905000001', payment: 'cod',
        lines: [{ product: prod.id, nameSnapshot: prod.name, unitPrice: prod.price ?? 0, qty: 1 }],
      },
      overrideAccess: true,
    } as never)
    const res = await runPurge(payload, { log: () => {} })
    expect(res.refused).toContain((order as { code: string }).code)
    expect(await count('products', { isSample: { equals: true } })).toBeGreaterThan(200)
    await payload.update({ collection: 'orders', id: order.id, data: { status: 'cancelled' }, overrideAccess: true } as never)
    await payload.delete({ collection: 'orders', id: order.id, overrideAccess: true })
    expect((await runPurge(payload, { log: () => {} })).refused).toBeUndefined()
  })

  it('purge refuses when an inventory voucher names a sample product, and deletes nothing', async () => {
    const u = await payload.create({ collection: 'users', data: { email: `purge-${run}@test.local`, password: 'Passw0rd!x', name: 'Purge' } })
    const staff: StaffUser = { id: u.id, collection: 'users' }
    await runSeed(payload, { log: () => {}, skipImages: true })
    const prod = (await payload.find({ collection: 'products', where: { isSample: { equals: true } }, limit: 1, depth: 0, overrideAccess: true })).docs[0]
    const nm = await postPurchase(payload, staff, [{ product: prod.id, qty: 2, unitCost: 1000 }])
    const rows = async () => (await payload.count({ collection: 'stock-movements', where: { product: { equals: prod.id } }, overrideAccess: true })).totalDocs
    const rowsBefore = await rows()
    const samples = await count('products', { isSample: { equals: true } })

    const res = await runPurge(payload, { log: () => {} })
    expect(res.refused).toContain(nm.code as string)
    expect(res.products).toBe(0)
    expect(await count('products', { isSample: { equals: true } })).toBe(samples)
    expect(await rows()).toBe(rowsBefore)
    expect((await payload.findByID({ collection: 'products', id: prod.id, depth: 0, overrideAccess: true })).stockQty).toBe((prod.stockQty ?? 0) + 2)

    // A draft names its product too: the purge lists it as a draft.
    await payload.db.pool.query('DELETE FROM inventory_vouchers WHERE id = $1', [nm.id])
    const draft = await payload.create({ collection: 'inventory-vouchers', data: { type: 'write_off', reason: 'x', lines: [{ product: prod.id, qty: 1 }] } as never, overrideAccess: true })
    expect((await runPurge(payload, { log: () => {} })).refused).toContain(`nháp #${draft.id}`)
    await payload.delete({ collection: 'inventory-vouchers', id: draft.id, overrideAccess: true })
    expect((await runPurge(payload, { log: () => {} })).refused).toBeUndefined()
    expect(await count('products', { isSample: { equals: true } })).toBe(0)
  })
})
