import { revalidateTag } from 'next/cache'
import type { CollectionAfterChangeHook } from 'payload'

export const revalidateProduct: CollectionAfterChangeHook = ({ doc, previousDoc, req }) => {
  if (req.context?.skipRevalidate) return doc
  try {
    revalidateTag('products', { expire: 0 })
    if (doc?.slug) revalidateTag(`product:${doc.slug}`, { expire: 0 })
    if (previousDoc?.slug && previousDoc.slug !== doc?.slug) {
      revalidateTag(`product:${previousDoc.slug}`, { expire: 0 })
    }
  } catch {
    // No Next request context (scripts, tests): nothing to revalidate.
  }
  return doc
}
