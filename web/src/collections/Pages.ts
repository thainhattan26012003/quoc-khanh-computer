import type { CollectionConfig } from 'payload'

import { autoSlug } from '@/hooks/autoSlug'
import { revalidatePageChange } from '@/hooks/revalidateSettings'
import { loggedIn, publishedRead } from './access'

export const Pages: CollectionConfig = {
  slug: 'pages',
  labels: { singular: 'Trang', plural: 'Trang' },
  admin: { group: 'Nội dung', useAsTitle: 'title' },
  access: { read: publishedRead, create: loggedIn, update: loggedIn, delete: loggedIn },
  hooks: { afterChange: [revalidatePageChange] },
  fields: [
    { name: 'title', label: 'Tiêu đề', type: 'text', required: true },
    { name: 'slug', label: 'Đường dẫn', type: 'text', unique: true, index: true, hooks: { beforeValidate: [autoSlug('title')] } },
    { name: 'content', label: 'Nội dung', type: 'richText' },
    {
      name: 'status',
      label: 'Trạng thái',
      type: 'select',
      defaultValue: 'published',
      required: true,
      options: [
        { label: 'Nháp', value: 'draft' },
        { label: 'Đã đăng', value: 'published' },
      ],
    },
    { name: 'isSample', label: 'Dữ liệu mẫu', type: 'checkbox', defaultValue: false },
  ],
}
