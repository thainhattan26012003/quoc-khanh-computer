import type { CollectionConfig } from 'payload'

import { auditAfterChange, auditAfterDelete } from '@/hooks/auditLog'
import { inquiryEndpoint } from '@/endpoints/inquiry'
import { loggedIn } from './access'

export const Inquiries: CollectionConfig = {
  slug: 'inquiries',
  admin: { useAsTitle: 'customerName', defaultColumns: ['createdAt', 'type', 'customerName', 'phone', 'notifyStatus'] },
  // Public submissions go through POST /api/inquiries/submit (zod-validated); REST stays staff-only.
  access: { create: loggedIn, read: loggedIn, update: loggedIn, delete: loggedIn },
  endpoints: [inquiryEndpoint],
  hooks: { afterChange: [auditAfterChange('inquiries')], afterDelete: [auditAfterDelete('inquiries')] },
  fields: [
    {
      name: 'type',
      type: 'select',
      required: true,
      options: [
        { label: 'Build PC', value: 'build' },
        { label: 'Báo giá', value: 'quote' },
      ],
    },
    { name: 'customerName', type: 'text', required: true },
    { name: 'phone', type: 'text', required: true },
    { name: 'budget', type: 'number', min: 0 },
    { name: 'needs', type: 'textarea' },
    { name: 'items', type: 'textarea' },
    {
      name: 'notifyStatus',
      type: 'select',
      defaultValue: 'pending',
      options: ['pending', 'zalo_ok', 'email_only', 'failed'].map((v) => ({ label: v, value: v })),
    },
  ],
}
