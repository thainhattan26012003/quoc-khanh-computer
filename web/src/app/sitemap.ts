import type { MetadataRoute } from 'next'

import { categoryHref } from '@/lib/categoryPath'
import { getCategoryTree, type CategoryNode } from '@/lib/data/categories'
import { getPageSlugs, getPostSlugs, getProductSlugs } from '@/lib/data/content'
import { absoluteUrl } from '@/lib/domain/pages'

const flatten = (nodes: CategoryNode[]): CategoryNode[] => nodes.flatMap((n) => [n, ...flatten(n.children)])

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_SITE_URL
  const [tree, products, posts, pages] = await Promise.all([getCategoryTree(), getProductSlugs(), getPostSlugs(), getPageSlugs()])
  const u = (path: string) => absoluteUrl(path, base)
  return [
    { url: u('/') },
    { url: u('/build-pc') },
    { url: u('/gioi-thieu') },
    { url: u('/tu-van') },
    ...flatten(tree).map((c) => ({ url: u(categoryHref(c, tree)) })),
    ...products.map((p) => ({ url: u(`/san-pham/${p.slug}`), lastModified: p.updatedAt })),
    ...posts.map((slug) => ({ url: u(`/tu-van/${slug}`) })),
    ...pages.map((slug) => ({ url: u(`/chinh-sach/${slug}`) })),
  ]
}
