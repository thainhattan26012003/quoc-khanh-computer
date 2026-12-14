import type { CollectionConfig } from 'payload'

/** Rate-limit counters (DB-backed because serverless instances share no memory). */
export const RequestLogs: CollectionConfig = {
  slug: 'request-logs',
  admin: { hidden: true },
  access: { create: () => false, read: () => false, update: () => false, delete: () => false },
  fields: [
    { name: 'kind', type: 'select', required: true, index: true, options: ['lookup', 'checkout', 'inquiry'].map((v) => ({ label: v, value: v })) },
    { name: 'key', type: 'text', required: true, index: true },
  ],
}
