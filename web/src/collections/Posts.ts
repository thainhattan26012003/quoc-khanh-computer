import type { CollectionConfig } from 'payload'

import { autoSlug } from '@/hooks/autoSlug'
import { revalidatePostChange, revalidatePostDelete } from '@/hooks/revalidateSettings'
import { loggedIn, publishedRead } from './access'

export const Posts: CollectionConfig = {
  slug: 'posts',
  admin: { useAsTitle: 'title' },
  access: { read: publishedRead, create: loggedIn, update: loggedIn, delete: loggedIn },
  hooks: { afterChange: [revalidatePostChange], afterDelete: [revalidatePostDelete] },
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'slug', type: 'text', unique: true, index: true, hooks: { beforeValidate: [autoSlug('title')] } },
    { name: 'excerpt', type: 'textarea' },
    { name: 'cover', type: 'upload', relationTo: 'media' },
    { name: 'content', type: 'richText' },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'draft',
      required: true,
      index: true,
      options: [
        { label: 'Nháp', value: 'draft' },
        { label: 'Đã đăng', value: 'published' },
      ],
    },
    { name: 'isSample', type: 'checkbox', defaultValue: false },
  ],
}
