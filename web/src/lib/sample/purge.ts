import type { Payload, Where } from 'payload'

type Id = number | string
export type PurgeResult = {
  refused?: string
  products: number
  stockMovements: number
  media: number
  posts: number
  pages: number
}

const ctx = { skipRevalidate: true }
const chunk = <T,>(a: T[], n = 200): T[][] => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n))
const idOf = (v: unknown): Id | undefined =>
  v && typeof v === 'object' ? (v as { id: Id }).id : (v as Id | null | undefined) ?? undefined

async function ids(payload: Payload, collection: 'products' | 'brands' | 'categories' | 'posts' | 'pages', where: Where): Promise<Id[]> {
  const r = await payload.find({ collection, where, limit: 0, pagination: false, depth: 0, overrideAccess: true })
  return r.docs.map((d) => d.id)
}

async function del(payload: Payload, collection: 'products' | 'brands' | 'categories' | 'posts' | 'pages' | 'media' | 'stock-movements', list: Id[], key = 'id') {
  for (const part of chunk(list)) {
    await payload.delete({ collection, where: { [key]: { in: part } } as Where, context: ctx, overrideAccess: true })
  }
}

/** Deletes every isSample record (and media only they reference). Categories and brands are shop structure and are never deleted. Refuses if orders reference a sample product. */
export async function runPurge(payload: Payload, opts: { log?: (m: string) => void } = {}): Promise<PurgeResult> {
  const log = opts.log ?? console.log
  const out: PurgeResult = { products: 0, stockMovements: 0, media: 0, posts: 0, pages: 0 }

  const productIds = await ids(payload, 'products', { isSample: { equals: true } })

  if (productIds.length) {
    const codes = new Set<string>()
    for (const part of chunk(productIds)) {
      const r = await payload.find({
        collection: 'orders',
        where: { 'lines.product': { in: part } },
        limit: 0,
        pagination: false,
        depth: 0,
        overrideAccess: true,
      })
      for (const o of r.docs) codes.add(o.code)
    }
    if (codes.size) {
      out.refused = `Không xóa: ${codes.size} đơn hàng đang dùng sản phẩm mẫu (đơn hàng là dữ liệu thật): ${[...codes].join(', ')}`
      log(out.refused)
      return out
    }
  }

  // Media referenced by sample products and sample posts.
  const mediaCandidates = new Set<Id>()
  for (const part of chunk(productIds)) {
    const r = await payload.find({ collection: 'products', where: { id: { in: part } }, limit: part.length, depth: 0, overrideAccess: true })
    for (const p of r.docs) for (const im of p.images ?? []) {
      const m = idOf(im.image)
      if (m !== undefined) mediaCandidates.add(m)
    }
  }
  const samplePosts = await payload.find({ collection: 'posts', where: { isSample: { equals: true } }, limit: 0, pagination: false, depth: 0, overrideAccess: true })

  if (productIds.length) {
    const mv = await payload.count({ collection: 'stock-movements', where: { product: { in: productIds } }, overrideAccess: true })
    out.stockMovements = mv.totalDocs
    for (const part of chunk(productIds)) {
      // The ledger refuses deletes (ledgerGuards); sample products' rows are the one exception.
      await payload.delete({ collection: 'stock-movements', where: { product: { in: part } }, overrideAccess: true, context: { purgeSample: true } })
    }
    await del(payload, 'products', productIds)
    out.products = productIds.length
  }

  out.posts = samplePosts.docs.length
  await del(payload, 'posts', samplePosts.docs.map((d) => d.id))
  const samplePages = await ids(payload, 'pages', { isSample: { equals: true } })
  out.pages = samplePages.length
  await del(payload, 'pages', samplePages)

  for (const p of samplePosts.docs) {
    const cover = idOf(p.cover)
    if (cover !== undefined) mediaCandidates.add(cover)
  }

  // Media: delete only what nothing real references any more.
  for (const m of mediaCandidates) {
    const refs = await Promise.all([
      payload.count({ collection: 'products', where: { 'images.image': { equals: m } }, overrideAccess: true }),
      payload.count({ collection: 'brands', where: { logo: { equals: m } }, overrideAccess: true }),
      payload.count({ collection: 'categories', where: { image: { equals: m } }, overrideAccess: true }),
      payload.count({ collection: 'posts', where: { cover: { equals: m } }, overrideAccess: true }),
    ])
    if (refs.some((r) => r.totalDocs > 0)) continue
    await payload.delete({ collection: 'media', id: m, context: ctx, overrideAccess: true })
    out.media += 1
  }

  log(
    `Đã xóa dữ liệu mẫu: ${out.products} sản phẩm, ${out.stockMovements} dòng kho, ${out.media} ảnh, ${out.posts} bài, ${out.pages} trang`,
  )
  return out
}
