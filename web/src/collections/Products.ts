import type { CollectionConfig } from 'payload'

import { autoSlug } from '@/hooks/autoSlug'
import { auditAfterChange, auditAfterDelete } from '@/hooks/auditLog'
import { productBeforeDelete } from '@/hooks/deleteGuards'
import { lockRowsBeforeWrite } from '@/hooks/lockRows'
import { productStockAfterChange, productStockBeforeChange } from '@/hooks/productStock'
import { revalidateProduct } from '@/hooks/revalidateProduct'
import { productExportEndpoint, productImportEndpoint } from '@/endpoints/excel'
import { validateVatRate } from '@/lib/inventory/vat'
import { loggedIn, publishedRead, staffOrServer } from './access'

export const Products: CollectionConfig = {
  slug: 'products',
  labels: { singular: 'Sản phẩm', plural: 'Sản phẩm' },
  admin: { group: 'Hàng hóa', useAsTitle: 'name', defaultColumns: ['name', 'sku', 'price', 'stockQty', 'status'], listSearchableFields: ['name', 'sku'] },
  access: { read: publishedRead, create: loggedIn, update: loggedIn, delete: loggedIn },
  endpoints: [productExportEndpoint, productImportEndpoint],
  hooks: {
    beforeOperation: [lockRowsBeforeWrite('products')],
    beforeChange: [productStockBeforeChange],
    beforeDelete: [productBeforeDelete],
    afterChange: [auditAfterChange('products'), productStockAfterChange, revalidateProduct],
    afterDelete: [auditAfterDelete('products')],
  },
  fields: [
    { name: 'name', label: 'Tên', type: 'text', required: true },
    { name: 'slug', label: 'Đường dẫn', type: 'text', unique: true, index: true, hooks: { beforeValidate: [autoSlug('name')] } },
    { name: 'sku', label: 'SKU', type: 'text', required: true, unique: true, index: true },
    { name: 'category', label: 'Danh mục', type: 'relationship', relationTo: 'categories' },
    { name: 'brand', label: 'Hãng', type: 'relationship', relationTo: 'brands' },
    { name: 'images', label: 'Ảnh', labels: { singular: 'Ảnh', plural: 'Ảnh' }, type: 'array', fields: [{ name: 'image', label: 'Ảnh', type: 'upload', relationTo: 'media', required: true }] },
    { name: 'shortSpecs', label: 'Thông số ngắn', type: 'text' },
    {
      name: 'attrs',
      label: 'Thuộc tính lọc',
      labels: { singular: 'Thuộc tính', plural: 'Thuộc tính' },
      type: 'array',
      fields: [
        { name: 'key', label: 'Mã thuộc tính', type: 'text', required: true },
        { name: 'value', label: 'Giá trị', type: 'text', required: true },
        { name: 'numValue', label: 'Giá trị số', type: 'number' },
      ],
    },
    {
      name: 'specTable',
      label: 'Bảng thông số',
      labels: { singular: 'Dòng thông số', plural: 'Dòng thông số' },
      type: 'array',
      fields: [
        { name: 'label', label: 'Mục', type: 'text', required: true },
        { name: 'value', label: 'Giá trị', type: 'text', required: true },
      ],
    },
    { name: 'description', label: 'Mô tả', type: 'richText' },
    { name: 'warrantyMonths', label: 'Bảo hành (tháng)', type: 'number' },
    {
      name: 'price',
      label: 'Giá bán',
      type: 'number',
      min: 0,
      admin: {
        description: 'Để trống nghĩa là liên hệ',
        components: { Cell: { path: '/components/staff/cells/MoneyCell#MoneyCell', clientProps: { emptyText: 'Liên hệ' } } },
      },
    },
    { name: 'compareAtPrice', label: 'Giá gốc', type: 'number', min: 0 },
    {
      name: 'saleEndsAt',
      label: 'Giá giảm đến hết ngày',
      type: 'date',
      admin: {
        description: 'Hiện "Giá giảm đến hết …" trên web khi còn hạn. Để trống thì không hiện.',
        date: { pickerAppearance: 'dayOnly', displayFormat: 'dd/MM/yyyy' },
      },
    },
    { name: 'contactForPrice', label: 'Liên hệ báo giá', type: 'checkbox', defaultValue: false },
    {
      name: 'badges',
      label: 'Nhãn',
      type: 'select',
      hasMany: true,
      options: [
        { label: 'Hot', value: 'hot' },
        { label: 'Mới', value: 'new' },
      ],
    },
    { name: 'isPrebuiltPc', label: 'Là máy bộ', type: 'checkbox', defaultValue: false },
    {
      name: 'priceTier',
      label: 'Mốc giá máy bộ (triệu)',
      type: 'number',
      admin: { description: 'Chỉ nhận 10, 15, 20 hoặc 30' },
      validate: (v: number | null | undefined) =>
        v == null || [10, 15, 20, 30].includes(v) ? true : 'Chỉ nhận 10, 15, 20 hoặc 30',
    },
    // Khối chỉ đọc "Tồn kho": tồn, giá vốn, bán 30 ngày, đủ bán, 10 dòng sổ kho gần nhất, nút "Xem thẻ kho".
    {
      name: 'stockSummary',
      type: 'ui',
      admin: { components: { Field: '/components/staff/fields/ProductStockField#ProductStockField' } },
    },
    {
      name: 'stockQty',
      label: 'Tồn kho',
      type: 'number',
      defaultValue: 0,
      required: true,
      // Moves only through the stock ledger (vouchers, orders). Staff input is dropped; productStock refuses server writes.
      access: { read: staffOrServer, create: () => false, update: () => false },
      admin: {
        readOnly: true,
        description: 'Chỉ đổi qua phiếu kho (Kho → Phiếu kho)',
        components: { Cell: '/components/staff/cells/StockCell#StockCell' },
      },
    },
    {
      name: 'avgCost',
      label: 'Giá vốn bình quân',
      type: 'number',
      defaultValue: 0,
      access: { read: staffOrServer, create: () => false, update: () => false },
      admin: { readOnly: true },
    },
    {
      name: 'stockValue',
      label: 'Giá trị tồn',
      type: 'number',
      defaultValue: 0,
      access: { read: staffOrServer, create: () => false, update: () => false },
      admin: { readOnly: true },
    },
    {
      name: 'vatRate',
      label: 'Thuế suất GTGT (%)',
      type: 'number',
      validate: validateVatRate,
      admin: { description: 'Để trống thì theo bảng thuế suất trong Cài đặt' },
    },
    { name: 'lowStockThreshold', label: 'Ngưỡng sắp hết', type: 'number', defaultValue: 3 },
    { name: 'allowPreorder', label: 'Cho đặt trước', type: 'checkbox', defaultValue: false },
    { name: 'preorderDays', label: 'Số ngày hàng về', type: 'number', defaultValue: 3 },
    { name: 'soldCount', label: 'Đã bán', type: 'number', defaultValue: 0, access: { read: staffOrServer, create: () => false, update: () => false }, admin: { readOnly: true } },
    {
      name: 'status',
      label: 'Trạng thái',
      type: 'select',
      defaultValue: 'draft',
      required: true,
      index: true,
      options: [
        { label: 'Nháp', value: 'draft' },
        { label: 'Đã đăng', value: 'published' },
      ],
      admin: { components: { Cell: { path: '/components/staff/cells/StatusCell#StatusCell', clientProps: { tones: { draft: 'warn', published: 'ok' } } } } },
    },
    { name: 'isSample', label: 'Dữ liệu mẫu', type: 'checkbox', defaultValue: false, index: true },
  ],
}
