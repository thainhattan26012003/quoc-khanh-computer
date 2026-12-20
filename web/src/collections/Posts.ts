import type { CollectionConfig } from 'payload'

import { autoSlug } from '@/hooks/autoSlug'
import { revalidatePostChange, revalidatePostDelete } from '@/hooks/revalidateSettings'
import { loggedIn, publishedRead } from './access'

export const Posts: CollectionConfig = {
  slug: 'posts',
  labels: { singular: 'Bài viết', plural: 'Bài viết' },
  admin: { group: 'Nội dung', useAsTitle: 'title' },
  access: { read: publishedRead, create: loggedIn, update: loggedIn, delete: loggedIn },
  hooks: { afterChange: [revalidatePostChange], afterDelete: [revalidatePostDelete] },
  fields: [
    { name: 'title', label: 'Tiêu đề', type: 'text', required: true },
    { name: 'slug', label: 'Đường dẫn', type: 'text', unique: true, index: true, hooks: { beforeValidate: [autoSlug('title')] } },
    { name: 'excerpt', label: 'Tóm tắt', type: 'textarea' },
    { name: 'cover', label: 'Ảnh bìa', type: 'upload', relationTo: 'media' },
    { name: 'content', label: 'Nội dung', type: 'richText' },
    {
      name: 'status',
      label: 'Trạng thái',
      type: 'select',
      defaultValue: 'draft',
      required: true,
      index: true,
      options: [
        { label: 'Nháp', value: 'draft' },
        { label: 'Đã đăng', value: 'published' },
      ],
    },
    { name: 'isSample', label: 'Dữ liệu mẫu', type: 'checkbox', defaultValue: false },
  ],
}
