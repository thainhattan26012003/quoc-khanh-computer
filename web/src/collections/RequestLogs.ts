import type { CollectionConfig } from 'payload'

/** Rate-limit counters (DB-backed because serverless instances share no memory). */
export const RequestLogs: CollectionConfig = {
  slug: 'request-logs',
  labels: { singular: 'Nhật ký truy cập', plural: 'Nhật ký truy cập' },
  admin: { group: 'Hệ thống', hidden: true },
  access: { create: () => false, read: () => false, update: () => false, delete: () => false },
  fields: [
    {
      name: 'kind',
      label: 'Loại yêu cầu',
      type: 'select',
      required: true,
      index: true,
      options: [
        { label: 'Tra đơn', value: 'lookup' },
        { label: 'Đặt hàng', value: 'checkout' },
        { label: 'Gửi yêu cầu tư vấn', value: 'inquiry' },
        { label: 'Chat web', value: 'chat' },
      ],
    },
    { name: 'key', label: 'Khóa đếm', type: 'text', required: true, index: true },
  ],
}
