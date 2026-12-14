import { getCategoryTree, type CategoryNode } from '@/lib/data/categories'
import { getPageSlugs, getPostSlugs } from '@/lib/data/content'
import { getSearchItems } from '@/lib/data/products'
import type { KnownPaths } from '@/lib/domain/knownPaths'

// Read by src/proxy.ts to answer a real 404 for content URLs that do not exist. Every read is cached under the tag
// its edits expire ('products', 'settings', 'posts') and uses the same public access as the pages themselves.
export async function GET() {
  const [tree, items, pages, posts] = await Promise.all([getCategoryTree(), getSearchItems(), getPageSlugs(), getPostSlugs()])
  const categories: string[] = []
  const walk = (nodes: CategoryNode[], prefix: string[]) => {
    for (const n of nodes) {
      categories.push([...prefix, n.slug].join('/'))
      walk(n.children, [...prefix, n.slug])
    }
  }
  walk(tree, [])
  const body: KnownPaths = { categories, products: items.map((i) => i.slug).filter(Boolean), pages, posts }
  return Response.json(body, { headers: { 'Cache-Control': 'no-store' } })
}
