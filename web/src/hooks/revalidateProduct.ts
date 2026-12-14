import { revalidateTag } from 'next/cache'
import type { CollectionAfterChangeHook } from 'payload'

export function revalidateProductTags(slugs: (string | null | undefined)[]) {
  try {
    revalidateTag('products', { expire: 0 })
    for (const slug of new Set(slugs)) if (slug) revalidateTag(`product:${slug}`, { expire: 0 })
  } catch {
    // No Next request context (scripts, tests): nothing to revalidate.
  }
}

export const revalidateProduct: CollectionAfterChangeHook = ({ doc, previousDoc, req }) => {
  if (!req.context?.skipRevalidate) revalidateProductTags([doc?.slug, previousDoc?.slug])
  return doc
}
