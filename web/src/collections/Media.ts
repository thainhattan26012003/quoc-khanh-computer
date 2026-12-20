import type { CollectionConfig } from 'payload'

import { loggedIn } from './access'

export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: 'Ảnh', plural: 'Ảnh' },
  admin: { group: 'Hàng hóa' },
  access: {
    read: () => true,
    create: loggedIn,
    update: loggedIn,
    delete: loggedIn,
  },
  fields: [{ name: 'alt', label: 'Mô tả ảnh', type: 'text', required: true, admin: { description: 'Câu ngắn tả ảnh, cho người dùng trình đọc màn hình' } }],
  upload: true,
}
