import Fuse from 'fuse.js'
import { stripVietnamese } from './text'
import type { SearchItem } from './types'

export function createSearch(items: SearchItem[]): (q: string, limit?: number) => SearchItem[] {
  const docs = items.map((item) => ({
    item,
    name: stripVietnamese(item.name),
    brand: stripVietnamese(item.brand),
    category: stripVietnamese(item.categoryName),
  }))
  const fuse = new Fuse(docs, {
    threshold: 0.35,
    keys: [
      { name: 'name', weight: 3 },
      { name: 'brand', weight: 1 },
      { name: 'category', weight: 1 },
    ],
  })
  return (q, limit = 6) => {
    const query = stripVietnamese(q)
    if (!query) return []
    return fuse.search(query, { limit }).map((r) => r.item.item)
  }
}
