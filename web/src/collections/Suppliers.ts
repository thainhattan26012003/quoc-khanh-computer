import { APIError, type CollectionBeforeDeleteHook, type CollectionConfig } from 'payload'

import { auditAfterChange, auditAfterDelete } from '@/hooks/auditLog'
import { loggedIn } from './access'

/** Deleting a supplier would blank it on every voucher that names it (FK set null), posted ones included. */
const supplierBeforeDelete: CollectionBeforeDeleteHook = async ({ id, req }) => {
  const used = await req.payload.count({ collection: 'inventory-vouchers', where: { supplier: { equals: id } }, req, overrideAccess: true })
  if (used.totalDocs > 0) throw new APIError('Nhà cung cấp đã có phiếu kho, không xóa được.', 400, undefined, true)
}

export const Suppliers: CollectionConfig = {
  slug: 'suppliers',
  labels: { singular: 'Nhà cung cấp', plural: 'Nhà cung cấp' },
  admin: { group: 'Kho', useAsTitle: 'name', defaultColumns: ['name', 'taxCode', 'phone'] },
  access: { read: loggedIn, create: loggedIn, update: loggedIn, delete: loggedIn },
  hooks: {
    beforeDelete: [supplierBeforeDelete],
    afterChange: [auditAfterChange('suppliers')],
    afterDelete: [auditAfterDelete('suppliers')],
  },
  fields: [
    { name: 'name', label: 'Tên', type: 'text', required: true },
    { name: 'taxCode', label: 'Mã số thuế', type: 'text' },
    { name: 'phone', label: 'Số điện thoại', type: 'text' },
    { name: 'address', label: 'Địa chỉ', type: 'text' },
    { name: 'note', label: 'Ghi chú', type: 'textarea' },
    // Khối chỉ đọc "Mua hàng": số mua trong tháng, năm, phiếu gần đây, mặt hàng mua nhiều nhất (không lưu gì).
    {
      name: 'purchaseSummary',
      type: 'ui',
      admin: { components: { Field: '/components/staff/fields/SupplierSummaryField#SupplierSummaryField' } },
    },
  ],
}
