import type { Payload } from 'payload'

import { slugifyVi } from '@/lib/domain/text'
import { fetchProductImage } from './images'
import data from '../../../seed/products.sample.json'
import { lexical, SAMPLE_PAGES, SAMPLE_POSTS } from './content'

type SampleCategory = {
  name: string
  parent?: string
  order: number
  theme: 'light' | 'accent'
  filterDefinitions: { key: string; label: string; kind: 'enum' | 'range'; unit?: string }[]
}
type SampleProduct = {
  sku: string
  name: string
  category: string
  brand: string
  price: number | null
  compareAtPrice?: number
  contactForPrice: boolean
  shortSpecs: string
  attrs: { key: string; value: string; numValue?: number }[]
  specTable: { label: string; value: string }[]
  warrantyMonths: number
  stockQty: number
  allowPreorder: boolean
  badges: ('hot' | 'new')[]
  isPrebuiltPc: boolean
  priceTier?: number
  imageUrls: string[]
}

export type SeedResult = {
  categoriesCreated: number
  brandsCreated: number
  productsCreated: number
  productsSkipped: number
  mediaCreated: number
  postsCreated: number
  pagesCreated: number
}

const ctx = { skipRevalidate: true }

async function uploadImages(payload: Payload, p: SampleProduct, log: (m: string) => void): Promise<{ image: number }[]> {
  const images: { image: number }[] = []
  for (const [i, url] of (p.imageUrls ?? []).entries()) {
    try {
      const file = await fetchProductImage(url, `${slugifyVi(p.sku)}-${i + 1}`)
      const m = await payload.create({ collection: 'media', data: { alt: p.name }, file, context: ctx, overrideAccess: true })
      images.push({ image: m.id as number })
    } catch (e) {
      log(`Cảnh báo: không tải được ảnh ${url} (${p.sku}): ${(e as Error).message}`)
    }
  }
  return images
}

/**
 * Adds images to sample products that have none yet, from imageUrls in products.sample.json.
 * Idempotent: products that already have images are skipped.
 */
export async function backfillSampleImages(
  payload: Payload,
  opts: { log?: (m: string) => void } = {},
): Promise<{ updated: number; skipped: number; failed: number }> {
  const log = opts.log ?? console.log
  const out = { updated: 0, skipped: 0, failed: 0 }
  for (const p of data.products as SampleProduct[]) {
    if (!p.imageUrls?.length) continue
    const found = await payload.find({
      collection: 'products',
      where: { and: [{ sku: { equals: p.sku } }, { isSample: { equals: true } }] },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    const doc = found.docs[0]
    if (!doc || (doc.images?.length ?? 0) > 0) {
      out.skipped += 1
      continue
    }
    const images = await uploadImages(payload, p, log)
    if (!images.length) {
      out.failed += 1
      continue
    }
    await payload.update({ collection: 'products', id: doc.id, data: { images }, context: ctx, overrideAccess: true })
    out.updated += 1
    log(`Đã gắn ảnh: ${p.sku}`)
  }
  return out
}

/**
 * Idempotent: categories/brands match by slug, products by sku. Images are fetched only when imageUrls has entries
 * and `skipImages` is not set (e2e uses skipImages so tests never depend on the network).
 */
export async function runSeed(payload: Payload, opts: { log?: (m: string) => void; skipImages?: boolean } = {}): Promise<SeedResult> {
  const log = opts.log ?? console.log
  const result: SeedResult = { categoriesCreated: 0, brandsCreated: 0, productsCreated: 0, productsSkipped: 0, mediaCreated: 0, postsCreated: 0, pagesCreated: 0 }

  const categoryIds = new Map<string, number | string>()
  for (const c of data.categories as SampleCategory[]) {
    const slug = slugifyVi(c.name)
    const found = await payload.find({ collection: 'categories', where: { slug: { equals: slug } }, limit: 1, depth: 0, overrideAccess: true })
    if (found.docs[0]) {
      categoryIds.set(c.name, found.docs[0].id)
      continue
    }
    const created = await payload.create({
      collection: 'categories',
      data: {
        name: c.name,
        order: c.order,
        theme: c.theme,
        parent: c.parent ? (categoryIds.get(c.parent) as number) : undefined,
        filterDefinitions: c.filterDefinitions,
      },
      context: ctx,
      overrideAccess: true,
    })
    categoryIds.set(c.name, created.id)
    result.categoriesCreated += 1
  }

  const products = data.products as SampleProduct[]
  const brandIds = new Map<string, number | string>()
  for (const name of new Set(products.map((p) => p.brand))) {
    const found = await payload.find({ collection: 'brands', where: { slug: { equals: slugifyVi(name) } }, limit: 1, depth: 0, overrideAccess: true })
    if (found.docs[0]) {
      brandIds.set(name, found.docs[0].id)
      continue
    }
    const created = await payload.create({ collection: 'brands', data: { name }, context: ctx, overrideAccess: true })
    brandIds.set(name, created.id)
    result.brandsCreated += 1
  }

  const existing = new Set<string>()
  const skus = products.map((p) => p.sku)
  for (let i = 0; i < skus.length; i += 200) {
    const r = await payload.find({
      collection: 'products',
      where: { sku: { in: skus.slice(i, i + 200) } },
      limit: 200,
      depth: 0,
      pagination: false,
      overrideAccess: true,
    })
    for (const d of r.docs) existing.add(d.sku)
  }

  for (const p of products) {
    if (existing.has(p.sku)) {
      result.productsSkipped += 1
      continue
    }
    const images = opts.skipImages ? [] : await uploadImages(payload, p, log)
    result.mediaCreated += images.length
    await payload.create({
      collection: 'products',
      data: {
        name: p.name,
        sku: p.sku,
        category: categoryIds.get(p.category) as number,
        brand: brandIds.get(p.brand) as number,
        images,
        shortSpecs: p.shortSpecs,
        attrs: p.attrs,
        specTable: p.specTable,
        warrantyMonths: p.warrantyMonths,
        price: p.price,
        compareAtPrice: p.compareAtPrice,
        contactForPrice: p.contactForPrice,
        badges: p.badges,
        isPrebuiltPc: p.isPrebuiltPc,
        priceTier: p.priceTier,
        stockQty: p.stockQty,
        allowPreorder: p.allowPreorder,
        status: 'published',
        isSample: true,
      },
      context: ctx,
      overrideAccess: true,
    })
    result.productsCreated += 1
  }
  for (const post of SAMPLE_POSTS) {
    const found = await payload.find({ collection: 'posts', where: { slug: { equals: post.slug } }, limit: 1, depth: 0, overrideAccess: true })
    if (found.docs[0]) continue
    await payload.create({
      collection: 'posts',
      data: { title: post.title, slug: post.slug, excerpt: post.excerpt, content: lexical(post.blocks) as never, status: 'published', isSample: true },
      context: ctx,
      overrideAccess: true,
    })
    result.postsCreated += 1
  }
  for (const page of SAMPLE_PAGES) {
    const found = await payload.find({ collection: 'pages', where: { slug: { equals: page.slug } }, limit: 1, depth: 0, overrideAccess: true })
    if (found.docs[0]) continue
    await payload.create({
      collection: 'pages',
      data: { title: page.title, slug: page.slug, content: lexical(page.blocks) as never, status: 'published', isSample: true },
      context: ctx,
      overrideAccess: true,
    })
    result.pagesCreated += 1
  }
  log(
    `Dữ liệu mẫu: +${result.productsCreated} sản phẩm (bỏ qua ${result.productsSkipped} đã có), ` +
      `+${result.categoriesCreated} danh mục, +${result.brandsCreated} hãng, +${result.mediaCreated} ảnh, +${result.postsCreated} bài, +${result.pagesCreated} trang`,
  )
  return result
}
