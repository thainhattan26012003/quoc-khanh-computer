import type { CollectionConfig } from 'payload'

import { autoSlug } from '@/hooks/autoSlug'
import { auditAfterChange, auditAfterDelete } from '@/hooks/auditLog'
import { revalidateProduct } from '@/hooks/revalidateProduct'
import { loggedIn } from './access'

export const Categories: CollectionConfig = {
  slug: 'categories',
  labels: { singular: 'Danh mục', plural: 'Danh mục' },
  admin: { group: 'Hàng hóa', useAsTitle: 'name' },
  access: { read: () => true, create: loggedIn, update: loggedIn, delete: loggedIn },
  hooks: {
    afterChange: [auditAfterChange('categories'), revalidateProduct],
    afterDelete: [auditAfterDelete('categories')],
  },
  fields: [
    { name: 'name', label: 'Tên', type: 'text', required: true },
    { name: 'slug', label: 'Đường dẫn', type: 'text', unique: true, index: true, hooks: { beforeValidate: [autoSlug('name')] } },
    { name: 'parent', label: 'Danh mục cha', type: 'relationship', relationTo: 'categories' },
    { name: 'order', label: 'Thứ tự', type: 'number', defaultValue: 0 },
    {
      name: 'theme',
      label: 'Kiểu trang',
      type: 'select',
      defaultValue: 'light',
      options: [
        { label: 'Sáng', value: 'light' },
        { label: 'Gaming (dải màu nhấn)', value: 'accent' },
      ],
    },
    {
      name: 'filterDefinitions',
      label: 'Bộ lọc',
      labels: { singular: 'Bộ lọc', plural: 'Bộ lọc' },
      type: 'array',
      fields: [
        { name: 'key', label: 'Mã thuộc tính', type: 'text', required: true },
        { name: 'label', label: 'Tên hiển thị', type: 'text', required: true },
        { name: 'kind', label: 'Kiểu lọc', type: 'text', required: true },
        { name: 'unit', label: 'Đơn vị', type: 'text' },
      ],
    },
    { name: 'image', label: 'Ảnh', type: 'upload', relationTo: 'media' },
  ],
}
