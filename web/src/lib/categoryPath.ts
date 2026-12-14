import type { CategoryNode } from '@/lib/data/categories'
import type { FilterDefinition } from '@/lib/domain/types'

/** Slug chain from the top-level category down to `target`, or null when it is not in the tree. */
function chainTo(nodes: CategoryNode[], target: CategoryNode): CategoryNode[] | null {
  for (const n of nodes) {
    if (n === target || n.id === target.id) return [n]
    const sub = chainTo(n.children, target)
    if (sub) return [n, ...sub]
  }
  return null
}

/** `/<top>/<child>/...` — the one URL shape for a category (ruling R16). */
export function categoryHref(category: CategoryNode, tree: CategoryNode[]): string {
  const chain = chainTo(tree, category) ?? [category]
  return `/${chain.map((c) => c.slug).join('/')}`
}

/** Resolves a URL slug chain; every slug must be a direct child of the previous one. */
export function findCategoryChain(tree: CategoryNode[], slugs: string[]): CategoryNode[] | null {
  if (slugs.length === 0) return null
  const chain: CategoryNode[] = []
  let level = tree
  for (const s of slugs) {
    const hit = level.find((c) => c.slug === s)
    if (!hit) return null
    chain.push(hit)
    level = hit.children
  }
  return chain
}

/** Slugs of the node and all its descendants. */
export function subtreeSlugs(node: CategoryNode): string[] {
  return [node.slug, ...node.children.flatMap(subtreeSlugs)]
}

/** Attribute filters belong to leaf categories only. */
export function leafFilterDefs(node: CategoryNode): FilterDefinition[] {
  return node.children.length === 0 ? node.filterDefinitions : []
}
