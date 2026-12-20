import type { CollectionConfig } from 'payload'

import { loggedIn } from './access'

export const AuditLogs: CollectionConfig = {
  slug: 'audit-logs',
  labels: { singular: 'Nhật ký sửa đổi', plural: 'Nhật ký sửa đổi' },
  admin: { group: 'Hệ thống', useAsTitle: 'collection', defaultColumns: ['createdAt', 'collection', 'docId', 'operation', 'user'] },
  access: {
    // Created only by hooks with overrideAccess.
    create: () => false,
    read: loggedIn,
    update: () => false,
    delete: () => false,
  },
  fields: [
    { name: 'user', label: 'Người sửa', type: 'relationship', relationTo: 'users' },
    { name: 'collection', label: 'Bảng dữ liệu', type: 'text', required: true, index: true },
    { name: 'docId', label: 'Mã bản ghi', type: 'text', required: true, index: true },
    {
      name: 'operation',
      label: 'Thao tác',
      type: 'select',
      required: true,
      options: [
        { label: 'Tạo', value: 'create' },
        { label: 'Sửa', value: 'update' },
        { label: 'Xóa', value: 'delete' },
      ],
    },
    { name: 'changedFields', label: 'Trường đã đổi', type: 'json' },
  ],
}
