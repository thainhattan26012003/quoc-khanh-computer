import fs from 'node:fs/promises'
import path from 'node:path'

import type { Payload } from 'payload'

import { normalizeImage } from '@/lib/sample/images'

const EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif'])
const MAX_BYTES = 15_000_000

export type ParsedImageFile = { sku: string; order: number }

/**
 * `LGM-012.jpg` → { sku: 'LGM-012', order: 1 }; `LGM-012_2.png` → { sku: 'LGM-012', order: 2 }.
 * SKUs may contain '-', so extra images use '_<n>'. Returns null for non-image files.
 */
export function parseImageFileName(fileName: string): ParsedImageFile | null {
  const ext = path.extname(fileName).toLowerCase()
  if (!EXTENSIONS.has(ext)) return null
  const base = path.basename(fileName, path.extname(fileName)).trim()
  const m = /^(.+?)_(\d{1,2})$/.exec(base)
  const sku = (m ? m[1] : base).trim()
  if (!sku) return null
  return { sku, order: m ? Number(m[2]) : 1 }
}

/** Groups files by SKU (case-insensitive), each group sorted by order. */
export function groupImageFiles(fileNames: string[]): Map<string, { file: string; order: number }[]> {
  const groups = new Map<string, { file: string; order: number }[]>()
  for (const file of fileNames) {
    const parsed = parseImageFileName(file)
    if (!parsed) continue
    const key = parsed.sku.toUpperCase()
    const list = groups.get(key) ?? []
    list.push({ file, order: parsed.order })
    groups.set(key, list)
  }
  for (const list of groups.values()) list.sort((a, b) => a.order - b.order)
  return groups
}

export type FolderImportResult = {
  updated: string[]
  skippedHasImages: string[]
  unknownSku: string[]
  failed: { file: string; reason: string }[]
}

/**
 * Attaches images from a folder to products by SKU (works for sample and real products).
 * Products that already have images are skipped unless `replace` is true.
 */
export async function importImagesFromFolder(
  payload: Payload,
  dir: string,
  opts: { replace?: boolean; log?: (m: string) => void } = {},
): Promise<FolderImportResult> {
  const log = opts.log ?? console.log
  const result: FolderImportResult = { updated: [], skippedHasImages: [], unknownSku: [], failed: [] }
  const groups = groupImageFiles(await fs.readdir(dir))

  for (const [skuKey, files] of groups) {
    const found = await payload.find({
      collection: 'products',
      where: { sku: { equals: skuKey } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    })
    const product = found.docs[0] ?? (await findSkuCaseInsensitive(payload, skuKey))
    if (!product) {
      result.unknownSku.push(skuKey)
      continue
    }
    if (!opts.replace && (product.images?.length ?? 0) > 0) {
      result.skippedHasImages.push(product.sku)
      continue
    }
    const images: { image: number }[] = []
    for (const [i, { file }] of files.entries()) {
      try {
        const full = path.join(dir, file)
        const stat = await fs.stat(full)
        if (stat.size > MAX_BYTES) throw new Error('file quá 15 MB')
        const data = await normalizeImage(await fs.readFile(full))
        const media = await payload.create({
          collection: 'media',
          data: { alt: product.name },
          file: { data, mimetype: 'image/webp', name: `${product.sku.toLowerCase()}-${i + 1}.webp`, size: data.length },
          context: { skipRevalidate: true },
          overrideAccess: true,
        })
        images.push({ image: media.id as number })
      } catch (e) {
        result.failed.push({ file, reason: (e as Error).message })
      }
    }
    if (!images.length) continue
    await payload.update({
      collection: 'products',
      id: product.id,
      data: { images },
      context: { skipRevalidate: true },
      overrideAccess: true,
    })
    result.updated.push(product.sku)
    log(`Đã gắn ${images.length} ảnh: ${product.sku}`)
  }
  return result
}

async function findSkuCaseInsensitive(payload: Payload, skuKey: string) {
  const r = await payload.find({
    collection: 'products',
    where: { sku: { like: skuKey } },
    limit: 5,
    depth: 0,
    overrideAccess: true,
  })
  return r.docs.find((d) => d.sku.toUpperCase() === skuKey) ?? null
}
