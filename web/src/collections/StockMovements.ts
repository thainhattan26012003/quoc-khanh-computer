import type { CollectionConfig } from 'payload'

import { loggedIn } from './access'

export const StockMovements: CollectionConfig = {
  slug: 'stock-movements',
  admin: { defaultColumns: ['createdAt', 'product', 'qtyChange', 'reason', 'order'] },
  // Rows are written only by hooks with overrideAccess; nobody edits or deletes the ledger.
  access: { create: () => false, read: loggedIn, update: () => false, delete: () => false },
  fields: [
    { name: 'product', type: 'relationship', relationTo: 'products', required: true, index: true },
    { name: 'qtyChange', type: 'number', required: true, admin: { description: 'Âm là xuất kho' } },
    {
      name: 'reason',
      type: 'select',
      required: true,
      options: [
        { label: 'Bán hàng', value: 'sale' },
        { label: 'Hoàn kho (hủy đơn)', value: 'cancel_restore' },
        { label: 'Điều chỉnh tay', value: 'manual_adjust' },
      ],
    },
    { name: 'order', type: 'relationship', relationTo: 'orders', index: true },
    { name: 'note', type: 'text' },
    {
      name: 'importRef',
      type: 'text',
      index: true,
      admin: { description: 'Mã bản xuất Excel đã tạo dòng này: một bản xuất chỉ được áp chênh lệch tồn một lần' },
    },
    { name: 'user', type: 'relationship', relationTo: 'users' },
  ],
}
