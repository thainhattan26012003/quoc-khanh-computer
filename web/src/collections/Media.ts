import type { CollectionConfig } from 'payload'

import { loggedIn } from './access'

export const Media: CollectionConfig = {
  slug: 'media',
  access: {
    read: () => true,
    create: loggedIn,
    update: loggedIn,
    delete: loggedIn,
  },
  fields: [{ name: 'alt', type: 'text', required: true }],
  upload: true,
}
