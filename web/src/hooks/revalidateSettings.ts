import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, GlobalAfterChangeHook } from 'payload'

import { revalidateAfterCommit } from './revalidate'

export const revalidateSettingsGlobal: GlobalAfterChangeHook = ({ doc, req }) => {
  if (!req.context?.skipRevalidate) revalidateAfterCommit(['settings'])
  return doc
}

export const revalidatePageChange: CollectionAfterChangeHook = ({ doc, req }) => {
  if (!req.context?.skipRevalidate) revalidateAfterCommit(['settings'])
  return doc
}

export const revalidatePostChange: CollectionAfterChangeHook = ({ doc, req }) => {
  if (!req.context?.skipRevalidate) revalidateAfterCommit(['posts'])
  return doc
}

export const revalidatePostDelete: CollectionAfterDeleteHook = ({ doc, req }) => {
  if (!req.context?.skipRevalidate) revalidateAfterCommit(['posts'])
  return doc
}
