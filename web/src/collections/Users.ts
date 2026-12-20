import type { CollectionConfig } from 'payload'

export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: 'Người dùng', plural: 'Người dùng' },
  admin: { group: 'Hệ thống', useAsTitle: 'email' },
  auth: true,
  fields: [{ name: 'name', label: 'Tên', type: 'text' }],
}
