import type { CollectionConfig } from 'payload'

import { reportEndpoint } from '@/endpoints/reports'
import { ledgerBeforeChange, ledgerBeforeDelete } from '@/hooks/ledgerGuards'
import { loggedIn } from './access'

export const StockMovements: CollectionConfig = {
  slug: 'stock-movements',
  labels: { singular: 'Dòng sổ kho', plural: 'Sổ kho' },
  admin: { group: 'Kho', hidden: true, defaultColumns: ['occurredAt', 'product', 'reason', 'qtyChange', 'valueChange', 'qtyAfter'] },
  // Rows are written only by the ledger service (src/lib/inventory/ledger.ts); nobody edits or deletes them.
  access: { create: () => false, read: loggedIn, update: () => false, delete: () => false },
  endpoints: [reportEndpoint],
  hooks: { beforeChange: [ledgerBeforeChange], beforeDelete: [ledgerBeforeDelete] },
  // A product's chain order: re-costing and the reports read rows by (product, occurredAt, id). `id` is not a Payload
  // field and cannot join a compound index; ties within one instant are few and Postgres sorts them on top.
  indexes: [{ fields: ['product', 'occurredAt'] }],
  fields: [
    { name: 'product', label: 'Sản phẩm', type: 'relationship', relationTo: 'products', required: true, index: true },
    { name: 'qtyChange', label: 'Số lượng đổi', type: 'number', required: true, admin: { description: 'Âm là xuất kho' } },
    {
      name: 'reason',
      label: 'Lý do',
      type: 'select',
      required: true,
      options: [
        { label: 'Bán hàng', value: 'sale' },
        { label: 'Hoàn kho (hủy đơn)', value: 'cancel_restore' },
        { label: 'Điều chỉnh tay', value: 'manual_adjust' },
        { label: 'Tồn đầu kỳ', value: 'opening' },
        { label: 'Nhập mua', value: 'purchase' },
        { label: 'Trả nhà cung cấp', value: 'purchase_return' },
        { label: 'Khách trả hàng', value: 'customer_return' },
        { label: 'Xuất hủy', value: 'write_off' },
        { label: 'Kiểm kê', value: 'stocktake' },
      ],
    },
    { name: 'order', label: 'Đơn hàng', type: 'relationship', relationTo: 'orders', index: true },
    { name: 'note', label: 'Ghi chú', type: 'text' },
    {
      name: 'importRef',
      label: 'Mã bản xuất Excel',
      type: 'text',
      index: true,
      admin: { description: 'Mã bản xuất Excel đã tạo dòng này: một bản xuất chỉ được áp chênh lệch tồn một lần' },
    },
    { name: 'user', label: 'Người thực hiện', type: 'relationship', relationTo: 'users' },
    { name: 'voucher', label: 'Phiếu kho', type: 'relationship', relationTo: 'inventory-vouchers', index: true },
    {
      name: 'occurredAt',
      label: 'Thời điểm phát sinh',
      type: 'date',
      required: true,
      index: true,
      // Writers that do not pass it record "now". The valuation chain orders rows by (occurredAt, id).
      defaultValue: () => new Date().toISOString(),
      admin: { date: { pickerAppearance: 'dayAndTime', displayFormat: 'dd/MM/yyyy HH:mm' } },
    },
    { name: 'targetQty', label: 'Số đích (tồn đầu kỳ, kiểm kê)', type: 'number' },
    // unitCost and avgAfter keep full precision (rounded only for display); the money columns are whole đồng.
    { name: 'unitCost', label: 'Đơn giá vốn', type: 'number' },
    { name: 'valueChange', label: 'Giá trị đổi', type: 'number' },
    { name: 'cogsAdjust', label: 'Chỉnh giá vốn hàng bán', type: 'number' },
    { name: 'qtyAfter', label: 'Tồn sau', type: 'number' },
    { name: 'valueAfter', label: 'Giá trị tồn sau', type: 'number' },
    { name: 'avgAfter', label: 'Giá vốn bình quân sau', type: 'number' },
    { name: 'costMissing', label: 'Chưa có giá vốn', type: 'checkbox' },
    { name: 'cancelled', label: 'Đã hủy', type: 'checkbox', index: true, defaultValue: false },
    { name: 'reverses', label: 'Đảo của dòng', type: 'relationship', relationTo: 'stock-movements' },
  ],
}
