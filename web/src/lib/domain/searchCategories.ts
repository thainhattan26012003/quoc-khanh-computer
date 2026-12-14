import { categoryHref } from '@/lib/categoryPath'
import type { CategoryNode } from '@/lib/data/categories'

import { stripVietnamese } from './text'

export type CategoryHit = { name: string; href: string }

/** Categories whose accent-stripped name contains the accent-stripped query. */
export function matchCategories(cats: CategoryHit[], query: string, limit = 3): CategoryHit[] {
  const q = stripVietnamese(query)
  if (!q) return []
  return cats.filter((c) => stripVietnamese(c.name).includes(q)).slice(0, limit)
}

/** Flattens a category tree into name + URL pairs using the shared category URL helper. */
export function flattenCategories(tree: CategoryNode[]): CategoryHit[] {
  const out: CategoryHit[] = []
  const walk = (nodes: CategoryNode[]) => {
    for (const n of nodes) {
      out.push({ name: n.name, href: categoryHref(n, tree) })
      walk(n.children)
    }
  }
  walk(tree)
  return out
}
