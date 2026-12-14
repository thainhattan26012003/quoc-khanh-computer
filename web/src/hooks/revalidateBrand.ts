import type { CollectionAfterChangeHook, CollectionAfterDeleteHook } from 'payload'

import { revalidateAfterCommit } from './revalidate'

// Product cards and filters embed the brand name, so a brand edit must refresh every cached product read.
export const revalidateBrandAfterChange: CollectionAfterChangeHook = ({ doc, req }) => {
  if (!req.context?.skipRevalidate) revalidateAfterCommit(['products'])
  return doc
}

export const revalidateBrandAfterDelete: CollectionAfterDeleteHook = ({ doc, req }) => {
  if (!req.context?.skipRevalidate) revalidateAfterCommit(['products'])
  return doc
}
