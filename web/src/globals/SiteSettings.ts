import type { GlobalConfig } from 'payload'

import { auditGlobalAfterChange } from '@/hooks/auditLog'
import { revalidateSettingsGlobal } from '@/hooks/revalidateSettings'
import { loggedIn } from '@/collections/access'
import { validateVatRate } from '@/lib/inventory/vat'
import { vnDay } from '@/lib/inventory/voucherTypes'

export const SiteSettings: GlobalConfig = {
  slug: 'site-settings',
  label: 'Cài đặt cửa hàng',
  admin: { group: 'Hệ thống' },
  access: { read: () => true, update: loggedIn },
  hooks: { afterChange: [auditGlobalAfterChange('site-settings'), revalidateSettingsGlobal] },
  fields: [
    { name: 'legalName', label: 'Tên pháp nhân', type: 'text' },
    { name: 'brandName', label: 'Tên thương hiệu', type: 'text' },
    { name: 'taxCode', label: 'Mã số thuế', type: 'text' },
    { name: 'address', label: 'Địa chỉ', type: 'text' },
    { name: 'hotline', label: 'Hotline', type: 'text' },
    { name: 'openingHours', label: 'Giờ mở cửa', type: 'text' },
    { name: 'boCongThuongUrl', label: 'Link Bộ Công Thương', type: 'text' },
    { name: 'zaloPhone', label: 'Số Zalo', type: 'text' },
    { name: 'zaloGreeting', label: 'Lời chào Zalo', type: 'text', defaultValue: 'Chào cửa hàng' },
    {
      name: 'ownerDisplayName',
      label: 'Tên gọi chủ cửa hàng',
      type: 'text',
      admin: { description: 'Hiện trên nút: "Hỏi {tên} qua Zalo". Bỏ trống thì hiện "Chat Zalo với cửa hàng".' },
    },
    {
      name: 'bank',
      label: 'Tài khoản ngân hàng',
      type: 'group',
      fields: [
        { name: 'bankId', label: 'Mã ngân hàng', type: 'text' },
        { name: 'accountNo', label: 'Số tài khoản', type: 'text' },
        { name: 'accountName', label: 'Tên tài khoản', type: 'text' },
      ],
    },
    { name: 'installmentEnabled', label: 'Bật trả góp', type: 'checkbox', defaultValue: false },
    { name: 'botEnabled', label: 'Bot tự trả lời', type: 'checkbox', defaultValue: true, access: { read: ({ req }) => Boolean(req.user) } },
    {
      // Đọc công khai: layout của web đọc ô này để hiện hay ẩn nút mở khung chat.
      name: 'webChatEnabled',
      label: 'Hiện khung chat trên web',
      type: 'checkbox',
      defaultValue: false,
      admin: {
        description:
          'Chỉ bật sau khi chính sách bảo mật đã ghi việc chat được lưu và xử lý bằng AI, và đã chọn model cùng mức trần câu trả lời mỗi ngày (docs/deploy.md mục 5b).',
      },
    },
    { name: 'notifyEmail', label: 'Email nhận đơn', type: 'email', access: { read: ({ req }) => Boolean(req.user) } },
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
      labels: { singular: 'Mốc thuế suất', plural: 'Mốc thuế suất' },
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
