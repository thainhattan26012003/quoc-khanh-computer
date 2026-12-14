import type { CollectionAfterChangeHook } from 'payload'

import { revalidateAfterCommit } from './revalidate'

export function revalidateProductTags(slugs: (string | null | undefined)[]) {
  revalidateAfterCommit(['products', ...slugs.map((s) => (s ? `product:${s}` : null))])
}

export const revalidateProduct: CollectionAfterChangeHook = ({ doc, previousDoc, req }) => {
  if (!req.context?.skipRevalidate) revalidateProductTags([doc?.slug, previousDoc?.slug])
  return doc
}
