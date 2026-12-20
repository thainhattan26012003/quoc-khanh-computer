/** Every content URL that exists: category chains ("laptop/laptop-gaming"), product, policy page and post slugs. */
export type KnownPaths = { categories: string[]; products: string[]; pages: string[]; posts: string[] }

/**
 * First path segments that belong to other routes, never to the category catch-all. Keep in step with
 * src/app/(frontend) and src/app/(print) (a unit test lists their folders and fails when one is missing here).
 */
export const NON_CATALOG_ROOTS = new Set([
  'admin',
  'api',
  'build-pc',
  'cart-items.json',
  'dat-hang',
  'gio-hang',
  'gioi-thieu',
  'known-paths.json',
  'nhanh',
  'search-index.json',
  'so-sanh',
  'tim-kiem',
  'tra-don',
])

/** Routes whose second segment is a slug from the CMS; the first segment alone is a real page only where listed. */
const SLUG_ROUTES: Record<string, { list: keyof KnownPaths; indexExists: boolean }> = {
  'san-pham': { list: 'products', indexExists: false },
  'chinh-sach': { list: 'pages', indexExists: false },
  'tu-van': { list: 'posts', indexExists: true },
}

function segmentsOf(pathname: string): string[] | null {
  try {
    return pathname.split('/').filter(Boolean).map((s) => decodeURIComponent(s))
  } catch {
    return null
  }
}

/**
 * True when the URL is a content URL (a category chain, or /san-pham, /chinh-sach, /tu-van + slug) that does
 * not exist. Anything else (home, other routes, files) is not this check's business and answers false.
 */
export function isUnknownCatalogPath(pathname: string, known: KnownPaths): boolean {
  const segs = segmentsOf(pathname)
  if (!segs) return true
  if (segs.length === 0) return false
  const [root] = segs
  const slugRoute = SLUG_ROUTES[root]
  if (slugRoute) {
    if (segs.length === 1) return !slugRoute.indexExists
    return segs.length !== 2 || !known[slugRoute.list].includes(segs[1])
  }
  if (NON_CATALOG_ROOTS.has(root) || root.includes('.') || root.startsWith('_')) return false
  return !known.categories.includes(segs.join('/'))
}
