import type { CollectionConfig } from 'payload'

import { auditAfterChange, auditAfterDelete } from '@/hooks/auditLog'
import { inquiryEndpoint } from '@/endpoints/inquiry'
import { loggedIn } from './access'

export const Inquiries: CollectionConfig = {
  slug: 'inquiries',
  labels: { singular: 'Yêu cầu tư vấn', plural: 'Yêu cầu tư vấn' },
  admin: { group: 'Bán hàng', useAsTitle: 'customerName', defaultColumns: ['createdAt', 'type', 'customerName', 'phone', 'notifyStatus'] },
  // Public submissions go through POST /api/inquiries/submit (zod-validated); REST stays staff-only.
  access: { create: loggedIn, read: loggedIn, update: loggedIn, delete: loggedIn },
  endpoints: [inquiryEndpoint],
  hooks: { afterChange: [auditAfterChange('inquiries')], afterDelete: [auditAfterDelete('inquiries')] },
  fields: [
    {
      name: 'type',
      label: 'Loại yêu cầu',
      type: 'select',
      required: true,
      options: [
        { label: 'Lắp máy bộ', value: 'build' },
        { label: 'Báo giá', value: 'quote' },
      ],
    },
    { name: 'customerName', label: 'Tên khách', type: 'text', required: true },
    { name: 'phone', label: 'Số điện thoại', type: 'text', required: true },
    { name: 'budget', label: 'Ngân sách', type: 'number', min: 0 },
    { name: 'needs', label: 'Nhu cầu', type: 'textarea' },
    { name: 'items', label: 'Linh kiện quan tâm', type: 'textarea' },
    {
      name: 'notifyStatus',
      label: 'Báo yêu cầu',
      type: 'select',
      defaultValue: 'pending',
      options: [
        { label: 'Đang chờ', value: 'pending' },
        { label: 'Đã báo Zalo', value: 'zalo_ok' },
        { label: 'Chỉ email', value: 'email_only' },
        { label: 'Lỗi', value: 'failed' },
      ],
    },
  ],
}
