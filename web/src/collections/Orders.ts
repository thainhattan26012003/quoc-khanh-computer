import type { CollectionConfig } from 'payload'

import { auditAfterChange, auditAfterDelete } from '@/hooks/auditLog'
import { orderAfterChange, orderBeforeChange, orderBeforeValidate } from '@/hooks/orderStock'
import { checkoutEndpoint } from '@/endpoints/checkout'
import { orderLookupEndpoint } from '@/endpoints/orderLookup'
import { orderBeforeDelete } from '@/hooks/deleteGuards'
import { lockRowsBeforeWrite } from '@/hooks/lockRows'
import { ORDER_STATUS_OPTIONS } from '@/lib/domain/orderStatus'
import { validateVatRate } from '@/lib/inventory/vat'
import { loggedIn } from './access'

export const Orders: CollectionConfig = {
  slug: 'orders',
  disableDuplicate: true,
  admin: { useAsTitle: 'code', defaultColumns: ['code', 'status', 'customerName', 'phone', 'total', 'createdAt'] },
  // Public checkout/lookup are custom endpoints; REST on orders is staff-only.
  access: { create: loggedIn, read: loggedIn, update: loggedIn, delete: loggedIn },
  endpoints: [checkoutEndpoint, orderLookupEndpoint],
  hooks: {
    beforeOperation: [lockRowsBeforeWrite('orders')],
    beforeValidate: [orderBeforeValidate],
    beforeChange: [orderBeforeChange],
    beforeDelete: [orderBeforeDelete],
    afterChange: [auditAfterChange('orders'), orderAfterChange],
    afterDelete: [auditAfterDelete('orders')],
  },
  fields: [
    {
      name: 'statusAction',
      type: 'ui',
      admin: { components: { Field: '/components/admin/OrderStatusAction#OrderStatusAction' } },
    },
    { name: 'code', type: 'text', required: true, unique: true, index: true, admin: { readOnly: true } },
    {
      name: 'source',
      type: 'select',
      defaultValue: 'web',
      required: true,
      options: [
        { label: 'Web', value: 'web' },
        { label: 'Zalo', value: 'zalo' },
        { label: 'Tại cửa hàng', value: 'store' },
      ],
    },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'new',
      required: true,
      index: true,
      options: ORDER_STATUS_OPTIONS,
    },
    { name: 'customerName', type: 'text', required: true },
    {
      name: 'phone',
      type: 'text',
      index: true,
      // Only web checkout must carry a phone; staff-made zalo/store orders may omit it.
      validate: (val: string | null | undefined, { siblingData }: { siblingData: { source?: string } }) =>
        !val && siblingData?.source === 'web' ? 'Vui lòng nhập số điện thoại' : true,
    },
    { name: 'address', type: 'text' },
    { name: 'note', type: 'textarea' },
    {
      name: 'payment',
      type: 'select',
      required: true,
      options: [
        { label: 'Tiền mặt khi nhận hàng', value: 'cod' },
        { label: 'Chuyển khoản', value: 'bank_transfer' },
      ],
    },
    {
      name: 'lines',
      type: 'array',
      required: true,
      fields: [
        { name: 'product', type: 'relationship', relationTo: 'products', required: true },
        { name: 'nameSnapshot', type: 'text', required: true },
        { name: 'unitPrice', type: 'number', required: true, min: 0 },
        { name: 'qty', type: 'number', required: true, min: 1 },
        // Snapshot when the line is made or its product changes (product rate, else the default table); never recomputed otherwise.
        { name: 'vatRate', label: 'Thuế suất GTGT (%)', type: 'number', validate: validateVatRate, admin: { readOnly: true } },
      ],
    },
    { name: 'subtotal', type: 'number', admin: { readOnly: true } },
    { name: 'total', type: 'number', admin: { readOnly: true } },
    { name: 'trackingCode', type: 'text' },
    {
      name: 'notifyStatus',
      type: 'select',
      defaultValue: 'pending',
      // Written only by notifyNewOrder (a one-column SQL update): a staff save must not put back the value it loaded.
      access: { create: () => false, update: () => false },
      admin: { readOnly: true },
      options: ['pending', 'zalo_ok', 'email_only', 'failed'].map((v) => ({ label: v, value: v })),
    },
    { name: 'idempotencyKey', type: 'text', unique: true, index: true, admin: { readOnly: true } },
    { name: 'confirmedAt', type: 'date', admin: { readOnly: true } },
    { name: 'cancelledAt', type: 'date', admin: { readOnly: true } },
  ],
}
