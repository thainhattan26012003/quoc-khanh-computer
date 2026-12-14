import type { CollectionConfig } from 'payload'

import { autoSlug } from '@/hooks/autoSlug'
import { revalidatePageChange } from '@/hooks/revalidateSettings'
import { loggedIn, publishedRead } from './access'

export const Pages: CollectionConfig = {
  slug: 'pages',
  admin: { useAsTitle: 'title' },
  access: { read: publishedRead, create: loggedIn, update: loggedIn, delete: loggedIn },
  hooks: { afterChange: [revalidatePageChange] },
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'slug', type: 'text', unique: true, index: true, hooks: { beforeValidate: [autoSlug('title')] } },
    { name: 'content', type: 'richText' },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'published',
      required: true,
      options: [
        { label: 'Nháp', value: 'draft' },
        { label: 'Đã đăng', value: 'published' },
      ],
    },
    { name: 'isSample', type: 'checkbox', defaultValue: false },
  ],
}
