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
  admin: { useAsTitle: 'name', defaultColumns: ['name', 'sku', 'price', 'stockQty', 'status'], listSearchableFields: ['name', 'sku'] },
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
    { name: 'name', type: 'text', required: true },
    { name: 'slug', type: 'text', unique: true, index: true, hooks: { beforeValidate: [autoSlug('name')] } },
    { name: 'sku', type: 'text', required: true, unique: true, index: true },
    { name: 'category', type: 'relationship', relationTo: 'categories' },
    { name: 'brand', type: 'relationship', relationTo: 'brands' },
    { name: 'images', type: 'array', fields: [{ name: 'image', type: 'upload', relationTo: 'media', required: true }] },
    { name: 'shortSpecs', type: 'text' },
    {
      name: 'attrs',
      type: 'array',
      fields: [
        { name: 'key', type: 'text', required: true },
        { name: 'value', type: 'text', required: true },
        { name: 'numValue', type: 'number' },
      ],
    },
    {
      name: 'specTable',
      type: 'array',
      fields: [
        { name: 'label', type: 'text', required: true },
        { name: 'value', type: 'text', required: true },
      ],
    },
    { name: 'description', type: 'richText' },
    { name: 'warrantyMonths', type: 'number' },
    { name: 'price', type: 'number', min: 0, admin: { description: 'Để trống nghĩa là liên hệ' } },
    { name: 'compareAtPrice', type: 'number', min: 0 },
    {
      name: 'saleEndsAt',
      type: 'date',
      admin: {
        description: 'Hiện "Giá giảm đến hết …" trên web khi còn hạn. Để trống thì không hiện.',
        date: { pickerAppearance: 'dayOnly' },
      },
    },
    { name: 'contactForPrice', type: 'checkbox', defaultValue: false },
    {
      name: 'badges',
      type: 'select',
      hasMany: true,
      options: [
        { label: 'Hot', value: 'hot' },
        { label: 'Mới', value: 'new' },
      ],
    },
    { name: 'isPrebuiltPc', type: 'checkbox', defaultValue: false },
    {
      name: 'priceTier',
      type: 'number',
      admin: { description: 'Mốc giá PC (triệu): 10, 15, 20 hoặc 30' },
      validate: (v: number | null | undefined) =>
        v == null || [10, 15, 20, 30].includes(v) ? true : 'Chỉ nhận 10, 15, 20 hoặc 30',
    },
    {
      name: 'stockQty',
      type: 'number',
      defaultValue: 0,
      required: true,
      // Moves only through the stock ledger (vouchers, orders). Staff input is dropped; productStock refuses server writes.
      access: { read: staffOrServer, create: () => false, update: () => false },
      admin: { readOnly: true, description: 'Chỉ đổi qua phiếu kho (Kho → Phiếu kho)' },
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
    { name: 'lowStockThreshold', type: 'number', defaultValue: 3 },
    { name: 'allowPreorder', type: 'checkbox', defaultValue: false },
    { name: 'preorderDays', type: 'number', defaultValue: 3 },
    { name: 'soldCount', type: 'number', defaultValue: 0, access: { read: staffOrServer, create: () => false, update: () => false }, admin: { readOnly: true } },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'draft',
      required: true,
      index: true,
      options: [
        { label: 'Nháp', value: 'draft' },
        { label: 'Đã đăng', value: 'published' },
      ],
    },
    { name: 'isSample', type: 'checkbox', defaultValue: false, index: true },
  ],
}
