import type { GlobalConfig } from 'payload'

import { auditGlobalAfterChange } from '@/hooks/auditLog'
import { revalidateSettingsGlobal } from '@/hooks/revalidateSettings'
import { loggedIn } from '@/collections/access'
import { validateVatRate } from '@/lib/inventory/vat'
import { vnDay } from '@/lib/inventory/voucherTypes'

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
    {
      name: 'lockedThrough',
      label: 'Khóa sổ đến hết ngày',
      type: 'date',
      access: { read: ({ req }) => Boolean(req.user) },
      // Today is still being written (orders, vouchers): the lock can only cover finished days.
      validate: (v: string | Date | null | undefined) => {
        if (!v) return true
        if (Number.isNaN(new Date(v).getTime())) return 'Ngày không hợp lệ'
        return vnDay(v) < vnDay(new Date()) ? true : 'Chỉ khóa sổ được đến hôm qua'
      },
      admin: {
        date: { pickerAppearance: 'dayOnly', displayFormat: 'dd/MM/yyyy' },
        description: 'Không ghi, hủy phiếu, sửa dòng hàng của đơn hay tính lại giá vốn cho ngày từ ngày này trở về trước',
      },
    },
    {
      name: 'vatRates',
      label: 'Bảng thuế suất GTGT mặc định',
      type: 'array',
      access: { read: ({ req }) => Boolean(req.user) },
      admin: { description: 'Thuế suất cho sản phẩm để trống thuế suất, áp dụng từ ngày ghi ở mỗi dòng' },
      fields: [
        { name: 'from', label: 'Từ ngày', type: 'date', required: true, admin: { date: { pickerAppearance: 'dayOnly', displayFormat: 'dd/MM/yyyy' } } },
        {
          name: 'rate',
          label: 'Thuế suất (%)',
          type: 'number',
          required: true,
          // A custom validate replaces Payload's, required check included.
          validate: (v: number | null | undefined) => (v == null ? 'Nhập thuế suất' : validateVatRate(v)),
        },
      ],
    },
  ],
}
