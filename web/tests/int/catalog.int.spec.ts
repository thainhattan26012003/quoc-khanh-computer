import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { findDeals, findGamingProducts, toListingProduct } from '@/lib/data/productsRead'
import config from '@/payload.config'

let payload: Payload
let user: { id: number | string; email: string }
const run = Date.now().toString(36)

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const base = (over: Record<string, unknown> = {}): any => ({
  name: 'Sản phẩm test',
  sku: `SKU-${run}-${Math.random().toString(36).slice(2, 8)}`,
  price: 100000,
  status: 'published',
  ...over,
})

describe('catalog', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    user = await payload.create({
      collection: 'users',
      data: { email: `cat-${run}@test.local`, password: 'Passw0rd!x', name: 'Tester' },
    })
  })

  afterAll(async () => {
    delete process.env.SHOW_SAMPLE
    // Do not leave the brief-example product behind: e2e shares this DB and expects only the seed's G304.
    await payload.delete({ collection: 'products', where: { slug: { equals: 'chuot-logitech-g304' } }, overrideAccess: true })
  })

  it('auto-generates product slug from name', async () => {
    const p = await payload.create({
      collection: 'products',
      data: base({ name: `Chuột Logitech G304 ${run}` }),
      user,
    } as never)
    expect((p as { slug?: string }).slug).toBe(`chuot-logitech-g304-${run}`)
  })

  it('creates the exact slug for the brief example when free', async () => {
    const existing = await payload.find({
      collection: 'products',
      where: { slug: { equals: 'chuot-logitech-g304' } },
      overrideAccess: true,
    })
    for (const d of existing.docs) {
      await payload.delete({ collection: 'products', id: d.id, overrideAccess: true })
    }
    const p = await payload.create({
      collection: 'products',
      data: base({ name: 'Chuột Logitech G304' }),
      overrideAccess: true,
    })
    expect(p.slug).toBe('chuot-logitech-g304')
  })

  it('rejects duplicate sku', async () => {
    const sku = `DUP-${run}`
    await payload.create({ collection: 'products', data: base({ sku, name: `A ${run}` }), overrideAccess: true })
    await expect(
      payload.create({ collection: 'products', data: base({ sku, name: `B ${run}` }), overrideAccess: true }),
    ).rejects.toThrow()
  })

  it('hides drafts and samples from anonymous readers', async () => {
    const draft = await payload.create({
      collection: 'products',
      data: base({ name: `Draft ${run}`, status: 'draft' }),
      overrideAccess: true,
    })
    const sample = await payload.create({
      collection: 'products',
      data: base({ name: `Sample ${run}`, isSample: true }),
      overrideAccess: true,
    })
    const live = await payload.create({
      collection: 'products',
      data: base({ name: `Live ${run}` }),
      overrideAccess: true,
    })
    delete process.env.SHOW_SAMPLE
    let r = await payload.find({ collection: 'products', overrideAccess: false, limit: 500 })
    let ids = r.docs.map((d) => d.id)
    expect(ids).toContain(live.id)
    expect(ids).not.toContain(draft.id)
    expect(ids).not.toContain(sample.id)

    process.env.SHOW_SAMPLE = '1'
    r = await payload.find({ collection: 'products', overrideAccess: false, limit: 500 })
    ids = r.docs.map((d) => d.id)
    expect(ids).toContain(sample.id)
    expect(ids).not.toContain(draft.id)
    delete process.env.SHOW_SAMPLE
  })

  it('writes audit log on update with user and changed fields', async () => {
    const p = await payload.create({
      collection: 'products',
      data: base({ name: `Audit ${run}` }),
      overrideAccess: true,
    })
    await payload.update({
      collection: 'products',
      id: p.id,
      data: { price: 555000 },
      user,
      overrideAccess: false,
    } as never)
    const logs = await payload.find({
      collection: 'audit-logs',
      where: {
        and: [
          { collection: { equals: 'products' } },
          { docId: { equals: String(p.id) } },
          { operation: { equals: 'update' } },
        ],
      },
      overrideAccess: true,
    })
    expect(logs.totalDocs).toBe(1)
    const log = logs.docs[0]
    expect(log.changedFields as string[]).toContain('price')
    expect(log.changedFields as string[]).not.toContain('updatedAt')
    const logUser = typeof log.user === 'object' && log.user ? log.user.id : log.user
    expect(logUser).toBe(user.id)
  })

  it('denies anonymous writes', async () => {
    await expect(
      payload.create({ collection: 'products', data: base({ name: `Anon ${run}` }), overrideAccess: false }),
    ).rejects.toThrow()
  })

  it('denies update/delete of audit logs even for users', async () => {
    const logs = await payload.find({ collection: 'audit-logs', overrideAccess: true, limit: 1 })
    const id = logs.docs[0].id
    await expect(
      payload.update({ collection: 'audit-logs', id, data: { docId: 'x' }, user, overrideAccess: false } as never),
    ).rejects.toThrow()
    await expect(
      payload.delete({ collection: 'audit-logs', id, user, overrideAccess: false } as never),
    ).rejects.toThrow()
  })

  it('site-settings installmentEnabled defaults to false', async () => {
    const s = await payload.findGlobal({ slug: 'site-settings' })
    expect(s.installmentEnabled).toBe(false)
    expect(s.zaloGreeting).toBe('Chào cửa hàng')
  })

  it('hides notifyEmail from anonymous readers but not users', async () => {
    await payload.updateGlobal({ slug: 'site-settings', data: { notifyEmail: 'owner@test.local', hotline: '0900' }, overrideAccess: true })
    const anon = await payload.findGlobal({ slug: 'site-settings', overrideAccess: false })
    expect(anon.notifyEmail).toBeUndefined()
    expect(anon.hotline).toBe('0900')
    const authed = await payload.findGlobal({ slug: 'site-settings', overrideAccess: false, user } as never)
    expect(authed.notifyEmail).toBe('owner@test.local')
  })

  it('ignores soldCount writes from users', async () => {
    const p = await payload.create({ collection: 'products', data: base({ name: `Sold ${run}` }), overrideAccess: true })
    const u = await payload.update({
      collection: 'products', id: p.id, data: { soldCount: 99 }, overrideAccess: false, user,
    } as never)
    expect((u as { soldCount?: number }).soldCount).toBe(0)
  })

  it('create audit log excludes id from changedFields', async () => {
    const p = await payload.create({ collection: 'products', data: base({ name: `Cr ${run}` }), overrideAccess: true })
    const logs = await payload.find({
      collection: 'audit-logs',
      where: { and: [{ docId: { equals: String(p.id) } }, { operation: { equals: 'create' } }] },
      overrideAccess: true,
    })
    const f = logs.docs[0].changedFields as string[]
    expect(f).toContain('name')
    expect(f).not.toContain('id')
  })

  /** A 1x1 PNG in the media collection; the caller deletes it. */
  const tinyPhoto = () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64')
    const name = `img-${run}-${Math.random().toString(36).slice(2, 8)}.png`
    return payload.create({ collection: 'media', data: { alt: name }, file: { data: png, mimetype: 'image/png', name, size: png.length }, overrideAccess: true })
  }

  it('findDeals skips contact-for-price products, puts deals with a photo first, then ranks by saving', async () => {
    const photo = await tinyPhoto()
    const images = [{ image: photo.id }]
    const big = await payload.create({
      collection: 'products',
      data: base({ name: `Deal lớn ${run}`, price: 1000, stockQty: 5, compareAtPrice: 9_000_000_000, images }),
      overrideAccess: true,
    })
    const small = await payload.create({
      collection: 'products',
      data: base({ name: `Deal nhỏ ${run}`, price: 1000, stockQty: 5, compareAtPrice: 8_000_000_000, images }),
      overrideAccess: true,
    })
    // The biggest saving of all, but no photo: after every deal that has one.
    const bare = await payload.create({
      collection: 'products',
      data: base({ name: `Deal không ảnh ${run}`, price: 1000, stockQty: 5, compareAtPrice: 9_500_000_000 }),
      overrideAccess: true,
    })
    const contact = await payload.create({
      collection: 'products',
      data: base({ name: `Deal liên hệ ${run}`, price: 1000, stockQty: 5, compareAtPrice: 99_000_000_000, contactForPrice: true, images }),
      overrideAccess: true,
    })
    try {
      const ids = (await findDeals()).map((d) => d.id)
      expect(ids).not.toContain(String(contact.id))
      expect(ids.slice(0, 2)).toEqual([String(big.id), String(small.id)])
      expect(ids.indexOf(String(bare.id)) === -1 || ids.indexOf(String(bare.id)) > 1).toBe(true)
    } finally {
      // e2e shares this DB and renders the real deal section: drafts (not deletable once stock history exists) leave no outsized discounts on the live list.
      for (const d of [big, small, bare, contact]) await payload.update({ collection: 'products', id: d.id, data: { status: 'draft', images: [] }, overrideAccess: true })
      await payload.delete({ collection: 'media', id: photo.id, overrideAccess: true })
    }
  })

  it('findGamingProducts: products with a photo first, best sellers first within each, 4 at most', async () => {
    const cat = await payload.create({ collection: 'categories', data: { name: `Gaming test ${run}`, order: 99 } as never, overrideAccess: true })
    const photo = await tinyPhoto()
    const mk = (name: string, soldCount: number, withPhoto: boolean) =>
      payload.create({
        collection: 'products',
        data: base({ name: `${name} ${run}`, category: cat.id, soldCount, ...(withPhoto ? { images: [{ image: photo.id }] } : {}) }),
        overrideAccess: true,
      })
    const made = [await mk('Bán chạy không ảnh', 90, false), await mk('Bán vừa không ảnh', 50, false), await mk('Bán chậm có ảnh', 1, true), await mk('Bán ít không ảnh', 5, false), await mk('Bán ít nhất không ảnh', 0, false)]
    try {
      const names = (await findGamingProducts([String(cat.id)])).map((p) => p.name.replace(` ${run}`, ''))
      expect(names).toEqual(['Bán chậm có ảnh', 'Bán chạy không ảnh', 'Bán vừa không ảnh', 'Bán ít không ảnh'])
    } finally {
      for (const p of made) await payload.delete({ collection: 'products', id: p.id, overrideAccess: true })
      await payload.delete({ collection: 'media', id: photo.id, overrideAccess: true })
      await payload.delete({ collection: 'categories', id: cat.id, overrideAccess: true })
    }
  })

  it('toListingProduct keeps at most 3 images, the first one as image', async () => {
    // 1x1 transparent PNG
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64')
    const media = await payload.create({
      collection: 'media',
      data: { alt: `ảnh ${run}` },
      file: { data: png, mimetype: 'image/png', name: `img-${run}.png`, size: png.length },
      overrideAccess: true,
    })
    const p = await payload.create({
      collection: 'products',
      data: base({ name: `Bốn ảnh ${run}`, images: [1, 2, 3, 4].map(() => ({ image: media.id })) }),
      overrideAccess: true,
    })
    try {
      const full = await payload.findByID({ collection: 'products', id: p.id, depth: 1, overrideAccess: true })
      const card = toListingProduct(full)
      expect(card.images).toHaveLength(3)
      expect(card.image).toBe(card.images[0])
    } finally {
      await payload.delete({ collection: 'products', id: p.id, overrideAccess: true })
      await payload.delete({ collection: 'media', id: media.id, overrideAccess: true })
    }
  })
})
