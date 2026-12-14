import type { CollectionConfig } from 'payload'

import { loggedIn } from './access'

export const AuditLogs: CollectionConfig = {
  slug: 'audit-logs',
  admin: { useAsTitle: 'collection', defaultColumns: ['createdAt', 'collection', 'docId', 'operation', 'user'] },
  access: {
    // Created only by hooks with overrideAccess.
    create: () => false,
    read: loggedIn,
    update: () => false,
    delete: () => false,
  },
  fields: [
    { name: 'user', type: 'relationship', relationTo: 'users' },
    { name: 'collection', type: 'text', required: true, index: true },
    { name: 'docId', type: 'text', required: true, index: true },
    {
      name: 'operation',
      type: 'select',
      required: true,
      options: [
        { label: 'create', value: 'create' },
        { label: 'update', value: 'update' },
        { label: 'delete', value: 'delete' },
      ],
    },
    { name: 'changedFields', type: 'json' },
  ],
}
