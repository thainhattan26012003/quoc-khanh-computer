import type { Access, Where } from 'payload'

export const loggedIn: Access = ({ req }) => Boolean(req.user)

/** Public sees published (and non-sample unless SHOW_SAMPLE=1); users see everything. */
export const publishedRead: Access = ({ req }) => {
  if (req.user) return true
  const where: Where = { status: { equals: 'published' } }
  if (process.env.SHOW_SAMPLE !== '1') {
    return { and: [where, { isSample: { not_equals: true } }] }
  }
  return where
}
