import type { Access, CollectionConfig, FieldAccess } from 'payload'

import { voucherCancelEndpoint, voucherCopyEndpoint, voucherImportEndpoint, voucherPostEndpoint, voucherTemplateEndpoint } from '@/endpoints/vouchers'
import { auditAfterChange, auditAfterDelete } from '@/hooks/auditLog'
import { lockRowsBeforeWrite } from '@/hooks/lockRows'
import { voucherBeforeChange, voucherBeforeDelete } from '@/hooks/voucherGuards'
import { validateVatRate } from '@/lib/inventory/vat'
import { PRICED_TYPES, TAXED_TYPES, VOUCHER_STATUS_LABEL, VOUCHER_TYPES, vnDay, type VoucherType } from '@/lib/inventory/voucherTypes'
import { loggedIn } from './access'

/** Second barrier for REST and the admin; the real lock is voucherGuards (the Local API skips access). */
const draftsOnly: Access = ({ req }) => (req.user ? { status: { equals: 'draft' } } : false)
/** Set only by the voucher service (overrideAccess): staff input to these fields is dropped. */
const serviceOnly: { create: FieldAccess; update: FieldAccess } = { create: () => false, update: () => false }

const typeIs =
  (...types: readonly VoucherType[]) =>
  (data: Partial<{ type: VoucherType }> | undefined) =>
    Boolean(data?.type && types.includes(data.type))

export const InventoryVouchers: CollectionConfig = {
  slug: 'inventory-vouchers',
  labels: { singular: 'Phiếu kho', plural: 'Phiếu kho' },
  disableDuplicate: true,
  // Posting, cancelling and copying go through the voucher service (src/lib/inventory/vouchers.ts).
  endpoints: [voucherPostEndpoint, voucherCancelEndpoint, voucherCopyEndpoint, voucherTemplateEndpoint, voucherImportEndpoint],
  // Ẩn khỏi giao diện Payload (T7): soạn và xem phiếu ở /admin/kho/phieu. REST và Local API không đổi.
  admin: { hidden: true, group: 'Kho', useAsTitle: 'code', defaultColumns: ['code', 'type', 'docDate', 'status', 'supplier', 'total'] },
  access: { read: loggedIn, create: loggedIn, update: draftsOnly, delete: draftsOnly },
  hooks: {
    beforeOperation: [lockRowsBeforeWrite('inventory_vouchers')],
    beforeChange: [voucherBeforeChange],
    beforeDelete: [voucherBeforeDelete],
    afterChange: [auditAfterChange('inventory-vouchers')],
    afterDelete: [auditAfterDelete('inventory-vouchers')],
  },
  fields: [
    {
      name: 'actions',
      type: 'ui',
      admin: { components: { Field: '/components/admin/VoucherActions#VoucherActions' } },
    },
    {
      name: 'code',
      label: 'Số phiếu',
      type: 'text',
      unique: true,
      access: serviceOnly,
      admin: { readOnly: true, description: 'Gán khi ghi sổ' },
    },
    {
      name: 'type',
      label: 'Loại phiếu',
      type: 'select',
      required: true,
      options: Object.entries(VOUCHER_TYPES).map(([value, t]) => ({ value, label: t.label })),
    },
    {
      name: 'status',
      label: 'Trạng thái',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      index: true,
      access: serviceOnly,
      admin: { readOnly: true },
      options: Object.entries(VOUCHER_STATUS_LABEL).map(([value, label]) => ({ value, label })),
    },
    {
      name: 'docDate',
      label: 'Ngày chứng từ',
      type: 'date',
      required: true,
      index: true,
      // 12:00 UTC of the Vietnam day, the same instant the admin day picker stores.
      defaultValue: () => `${vnDay(new Date())}T12:00:00.000Z`,
      admin: { date: { pickerAppearance: 'dayOnly', displayFormat: 'dd/MM/yyyy' } },
    },
    {
      name: 'supplier',
      label: 'Nhà cung cấp',
      type: 'relationship',
      relationTo: 'suppliers',
      admin: { condition: typeIs(...TAXED_TYPES) },
    },
    { name: 'invoiceSymbol', label: 'Ký hiệu hóa đơn', type: 'text', admin: { condition: typeIs(...TAXED_TYPES) } },
    { name: 'invoiceNo', label: 'Số hóa đơn', type: 'text', admin: { condition: typeIs(...TAXED_TYPES) } },
    {
      name: 'invoiceDate',
      label: 'Ngày hóa đơn',
      type: 'date',
      admin: { condition: typeIs(...TAXED_TYPES), date: { pickerAppearance: 'dayOnly', displayFormat: 'dd/MM/yyyy' } },
    },
    {
      name: 'sourceVoucher',
      label: 'Phiếu nhập gốc',
      type: 'relationship',
      relationTo: 'inventory-vouchers',
      admin: { condition: typeIs('purchase_return') },
    },
    { name: 'order', label: 'Đơn hàng gốc', type: 'relationship', relationTo: 'orders', admin: { condition: typeIs('customer_return') } },
    { name: 'reason', label: 'Lý do', type: 'textarea', admin: { condition: typeIs('write_off') } },
    {
      name: 'lines',
      label: 'Dòng phiếu',
      labels: { singular: 'Dòng phiếu', plural: 'Dòng phiếu' },
      type: 'array',
      required: true,
      minRows: 1,
      admin: { description: 'Kiểm kê và tồn đầu kỳ: Số lượng là số tồn thực có (số đếm được), không phải số chênh lệch.' },
      fields: [
        { name: 'product', label: 'Sản phẩm', type: 'relationship', relationTo: 'products', required: true },
        { name: 'qty', label: 'Số lượng', type: 'number', required: true, min: 0 },
        {
          name: 'unitCost',
          label: 'Đơn giá (chưa VAT)',
          type: 'number',
          min: 0,
          admin: { condition: typeIs(...PRICED_TYPES) },
        },
        {
          name: 'vatRate',
          label: 'Thuế suất GTGT (%)',
          type: 'number',
          validate: validateVatRate,
          admin: {
            condition: typeIs(...TAXED_TYPES),
            description: 'Để trống thì theo thuế suất của sản phẩm, rồi bảng thuế suất trong Cài đặt',
          },
        },
        { name: 'note', label: 'Ghi chú', type: 'text' },
      ],
    },
    { name: 'amount', label: 'Tiền hàng', type: 'number', admin: { readOnly: true } },
    { name: 'vatAmount', label: 'Tiền thuế GTGT', type: 'number', admin: { readOnly: true } },
    { name: 'total', label: 'Tổng cộng', type: 'number', admin: { readOnly: true } },
    { name: 'postedAt', label: 'Ghi sổ lúc', type: 'date', access: serviceOnly, admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime', displayFormat: 'dd/MM/yyyy HH:mm' } } },
    { name: 'postedBy', label: 'Người ghi sổ', type: 'relationship', relationTo: 'users', access: serviceOnly, admin: { readOnly: true } },
    { name: 'cancelledAt', label: 'Hủy lúc', type: 'date', access: serviceOnly, admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime', displayFormat: 'dd/MM/yyyy HH:mm' } } },
    { name: 'cancelledBy', label: 'Người hủy', type: 'relationship', relationTo: 'users', access: serviceOnly, admin: { readOnly: true } },
    { name: 'cancelReason', label: 'Lý do hủy', type: 'textarea', access: serviceOnly, admin: { readOnly: true } },
  ],
}
