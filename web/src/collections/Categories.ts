import type { CollectionConfig } from 'payload'

import { autoSlug } from '@/hooks/autoSlug'
import { auditAfterChange, auditAfterDelete } from '@/hooks/auditLog'
import { revalidateProduct } from '@/hooks/revalidateProduct'
import { loggedIn } from './access'

export const Categories: CollectionConfig = {
  slug: 'categories',
  admin: { useAsTitle: 'name' },
  access: { read: () => true, create: loggedIn, update: loggedIn, delete: loggedIn },
  hooks: {
    afterChange: [auditAfterChange('categories'), revalidateProduct],
    afterDelete: [auditAfterDelete('categories')],
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'slug', type: 'text', unique: true, index: true, hooks: { beforeValidate: [autoSlug('name')] } },
    { name: 'parent', type: 'relationship', relationTo: 'categories' },
    { name: 'order', type: 'number', defaultValue: 0 },
    {
      name: 'theme',
      type: 'select',
      defaultValue: 'light',
      options: [
        { label: 'Sáng', value: 'light' },
        { label: 'Gaming (dải màu nhấn)', value: 'accent' },
      ],
    },
    {
      name: 'filterDefinitions',
      type: 'array',
      fields: [
        { name: 'key', type: 'text', required: true },
        { name: 'label', type: 'text', required: true },
        { name: 'kind', type: 'text', required: true },
        { name: 'unit', type: 'text' },
      ],
    },
    { name: 'image', type: 'upload', relationTo: 'media' },
  ],
}
