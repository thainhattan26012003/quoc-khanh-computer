import type { GlobalConfig } from 'payload'

import { auditGlobalAfterChange } from '@/hooks/auditLog'
import { revalidateSettingsGlobal } from '@/hooks/revalidateSettings'
import { loggedIn } from '@/collections/access'

export const SiteSettings: GlobalConfig = {
  slug: 'site-settings',
  access: { read: () => true, update: loggedIn },
  hooks: { afterChange: [auditGlobalAfterChange('site-settings'), revalidateSettingsGlobal] },
  fields: [
    { name: 'legalName', type: 'text' },
    { name: 'brandName', type: 'text' },
    { name: 'taxCode', type: 'text' },
    { name: 'address', type: 'text' },
    { name: 'hotline', type: 'text' },
    { name: 'openingHours', type: 'text' },
    { name: 'boCongThuongUrl', type: 'text' },
    { name: 'zaloPhone', type: 'text' },
    { name: 'zaloGreeting', type: 'text', defaultValue: 'Chào cửa hàng' },
    {
      name: 'ownerDisplayName',
      type: 'text',
      admin: { description: 'Hiện trên nút: "Hỏi {tên} qua Zalo". Bỏ trống thì hiện "Chat Zalo với cửa hàng".' },
    },
    {
      name: 'bank',
      type: 'group',
      fields: [
        { name: 'bankId', type: 'text' },
        { name: 'accountNo', type: 'text' },
        { name: 'accountName', type: 'text' },
      ],
    },
    { name: 'installmentEnabled', type: 'checkbox', defaultValue: false },
    { name: 'notifyEmail', type: 'email', access: { read: ({ req }) => Boolean(req.user) } },
  ],
}
