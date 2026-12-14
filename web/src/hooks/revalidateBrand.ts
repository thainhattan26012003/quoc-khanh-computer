import { revalidateTag } from 'next/cache'
import type { CollectionAfterChangeHook, CollectionAfterDeleteHook } from 'payload'

// Product cards and filters embed the brand name, so a brand edit must refresh every cached product read.
const refresh = () => {
  try {
    revalidateTag('products', { expire: 0 })
  } catch {
    // No Next request context (scripts, tests): nothing to revalidate.
  }
}

export const revalidateBrandAfterChange: CollectionAfterChangeHook = ({ doc, req }) => {
  if (!req.context?.skipRevalidate) refresh()
  return doc
}

export const revalidateBrandAfterDelete: CollectionAfterDeleteHook = ({ doc, req }) => {
  if (!req.context?.skipRevalidate) refresh()
  return doc
}
