import type { FieldHook } from 'payload'

import { slugifyVi } from '@/lib/domain/text'

/** Fills `slug` from `source` field when the slug is empty. */
export const autoSlug =
  (source: string): FieldHook =>
  ({ value, data, originalDoc }) => {
    if (typeof value === 'string' && value.trim() !== '') return value
    const src = (data?.[source] ?? originalDoc?.[source]) as unknown
    return typeof src === 'string' ? slugifyVi(src) : value
  }
