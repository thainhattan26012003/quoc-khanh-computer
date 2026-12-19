import { commitTransaction, createLocalReq, initTransaction, killTransaction, type Payload, type PayloadRequest, type Where } from 'payload'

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

/** A bulk delete reports per-document hook refusals in `errors` instead of throwing: any refusal stops the purge. */
async function del(payload: Payload, req: PayloadRequest, collection: 'products' | 'posts' | 'pages' | 'stock-movements', list: Id[], context: Record<string, unknown> = ctx) {
  for (const part of chunk(list)) {
    const res = await payload.delete({ collection, where: { id: { in: part } } as Where, context, overrideAccess: true, req })
    if (res.errors.length) {
      throw new Error(`Không xóa được ${res.errors.length} bản ghi ${collection}: ${[...new Set(res.errors.map((e) => e.message))].join('; ')}`)
    }
  }
}

/**
 * Deletes every isSample record (and media only they reference). Categories and brands are shop structure and are
 * never deleted. Refuses if an order or an inventory voucher names a sample product: both are real records, and a
 * voucher's ledger rows must never go. The database part runs in one transaction, so a refusal deletes nothing.
 */
export async function runPurge(payload: Payload, opts: { log?: (m: string) => void } = {}): Promise<PurgeResult> {
  const log = opts.log ?? console.log
  const out: PurgeResult = { products: 0, stockMovements: 0, media: 0, posts: 0, pages: 0 }

  const productIds = await ids(payload, 'products', { isSample: { equals: true } })

  if (productIds.length) {
    const codes = new Set<string>()
    const vouchers = new Set<string>()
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
      const v = await payload.find({
        collection: 'inventory-vouchers',
        where: { 'lines.product': { in: part } },
        pagination: false,
        depth: 0,
        overrideAccess: true,
        select: { code: true },
      })
      for (const d of v.docs) vouchers.add(d.code ?? `nháp #${d.id}`)
    }
    if (codes.size) {
      out.refused = `Không xóa: ${codes.size} đơn hàng đang dùng sản phẩm mẫu (đơn hàng là dữ liệu thật): ${[...codes].join(', ')}`
      log(out.refused)
      return out
    }
    if (vouchers.size) {
      out.refused = `Không xóa: ${vouchers.size} phiếu kho đang dùng sản phẩm mẫu (phiếu kho là chứng từ kế toán, xóa mẫu phải làm trước khi lập phiếu): ${[...vouchers].join(', ')}`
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

  const req = await createLocalReq({ context: ctx }, payload)
  await initTransaction(req)
  try {
    if (productIds.length) {
      const mv = await payload.find({ collection: 'stock-movements', where: { product: { in: productIds } }, pagination: false, depth: 0, select: {}, overrideAccess: true, req })
      out.stockMovements = mv.docs.length
      // The ledger refuses deletes (ledgerGuards); sample products' rows are the one exception.
      await del(payload, req, 'stock-movements', mv.docs.map((d) => d.id), { ...ctx, purgeSample: true })
      await del(payload, req, 'products', productIds)
      out.products = productIds.length
    }

    out.posts = samplePosts.docs.length
    await del(payload, req, 'posts', samplePosts.docs.map((d) => d.id))
    const samplePages = await ids(payload, 'pages', { isSample: { equals: true } })
    out.pages = samplePages.length
    await del(payload, req, 'pages', samplePages)
    await commitTransaction(req)
  } catch (e) {
    await killTransaction(req)
    out.refused = `Không xóa gì: ${e instanceof Error ? e.message : String(e)}`
    log(out.refused)
    return { ...out, products: 0, stockMovements: 0, posts: 0, pages: 0 }
  }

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
