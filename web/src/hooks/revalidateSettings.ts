import { revalidateTag } from 'next/cache'
import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, GlobalAfterChangeHook } from 'payload'

function bust(skip: unknown) {
  if (skip) return
  try {
    revalidateTag('settings', { expire: 0 })
  } catch {
    // No Next request context (scripts, tests): nothing to revalidate.
  }
}

export const revalidateSettingsGlobal: GlobalAfterChangeHook = ({ doc, req }) => {
  bust(req.context?.skipRevalidate)
  return doc
}

export const revalidatePageChange: CollectionAfterChangeHook = ({ doc, req }) => {
  bust(req.context?.skipRevalidate)
  return doc
}

function bustPosts(skip: unknown) {
  if (skip) return
  try {
    revalidateTag('posts', { expire: 0 })
  } catch {
    // No Next request context (scripts, tests): nothing to revalidate.
  }
}

export const revalidatePostChange: CollectionAfterChangeHook = ({ doc, req }) => {
  bustPosts(req.context?.skipRevalidate)
  return doc
}

export const revalidatePostDelete: CollectionAfterDeleteHook = ({ doc, req }) => {
  bustPosts(req.context?.skipRevalidate)
  return doc
}
