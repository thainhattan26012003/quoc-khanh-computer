import type {
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  GlobalAfterChangeHook,
  PayloadRequest,
} from 'payload'

const IGNORED = new Set(['id', 'updatedAt', 'createdAt'])

export function diffTopLevel(
  doc: Record<string, unknown> | undefined,
  previousDoc: Record<string, unknown> | undefined,
): string[] {
  const d = doc ?? {}
  const p = previousDoc ?? {}
  const keys = new Set([...Object.keys(d), ...Object.keys(p)])
  return [...keys].filter((k) => !IGNORED.has(k) && JSON.stringify(d[k]) !== JSON.stringify(p[k]))
}

async function writeLog(args: {
  req: PayloadRequest
  collection: string
  docId: string
  operation: 'create' | 'update' | 'delete'
  changedFields: string[]
}) {
  const { req, collection, docId, operation, changedFields } = args
  await req.payload.create({
    collection: 'audit-logs',
    data: {
      user: req.user?.collection === 'users' ? req.user.id : undefined,
      collection,
      docId,
      operation,
      changedFields,
    },
    req,
    overrideAccess: true,
  })
}

export const auditAfterChange =
  (collection: string): CollectionAfterChangeHook =>
  async ({ doc, previousDoc, operation, req }) => {
    await writeLog({
      req,
      collection,
      docId: String(doc.id),
      operation: operation === 'create' ? 'create' : 'update',
      changedFields: diffTopLevel(doc, operation === 'create' ? undefined : previousDoc),
    })
    return doc
  }

export const auditAfterDelete =
  (collection: string): CollectionAfterDeleteHook =>
  async ({ doc, id, req }) => {
    await writeLog({ req, collection, docId: String(id ?? doc?.id), operation: 'delete', changedFields: [] })
    return doc
  }

export const auditGlobalAfterChange =
  (slug: string): GlobalAfterChangeHook =>
  async ({ doc, previousDoc, req }) => {
    await writeLog({
      req,
      collection: slug,
      docId: slug,
      operation: 'update',
      changedFields: diffTopLevel(doc, previousDoc),
    })
    return doc
  }
