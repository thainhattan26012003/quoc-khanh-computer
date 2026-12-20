import { readdirSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { isUnknownCatalogPath, NON_CATALOG_ROOTS, type KnownPaths } from '@/lib/domain/knownPaths'

const known: KnownPaths = {
  categories: ['laptop', 'laptop/laptop-gaming', 'linh-kien/cpu'],
  products: ['chuot-g304', 'cpu-amd-ryzen-5'],
  pages: ['bao-hanh'],
  posts: ['chon-ram'],
}

describe('isUnknownCatalogPath', () => {
  it('lets existing categories and products through', () => {
    for (const p of ['/laptop', '/laptop/laptop-gaming', '/linh-kien/cpu/', '/san-pham/chuot-g304', '/chinh-sach/bao-hanh', '/tu-van', '/tu-van/chon-ram']) expect(isUnknownCatalogPath(p, known), p).toBe(false)
  })

  it('flags catalog URLs that do not exist', () => {
    for (const p of ['/khong-co', '/laptop/khong-co', '/laptop-gaming', '/linh-kien/cpu/them', '/san-pham/khong-co', '/san-pham', '/san-pham/chuot-g304/them', '/laptop/%E0%A4%A', '/chinh-sach', '/chinh-sach/khong-co', '/tu-van/khong-co'])
      expect(isUnknownCatalogPath(p, known), p).toBe(true)
  })

  it('never touches the home page, other routes or files', () => {
    for (const p of ['/', '/gio-hang', '/tim-kiem', '/admin/collections/orders', '/robots.txt', '/sitemap.xml', '/_next/static/x.js', '/favicon.ico'])
      expect(isUnknownCatalogPath(p, known), p).toBe(false)
  })

  it('names every static route folder of the storefront and the print pages', () => {
    // (print) holds /nhanh/in/*: proxy.ts runs there too, so a missing root would answer 404 for every print page.
    const routes = ['(frontend)', '(print)'].flatMap((group) =>
      readdirSync(path.resolve(__dirname, '../../src/app', group), { withFileTypes: true })
        .filter((d) => d.isDirectory() && !d.name.startsWith('[') && !d.name.startsWith('(') && !['san-pham', 'chinh-sach', 'tu-van'].includes(d.name))
        .map((d) => d.name),
    )
    expect(routes).toContain('nhanh')
    expect(routes.filter((r) => !NON_CATALOG_ROOTS.has(r))).toEqual([])
  })
})
