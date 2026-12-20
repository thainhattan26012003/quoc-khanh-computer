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
  labels: { singular: 'Đơn hàng', plural: 'Đơn hàng' },
  disableDuplicate: true,
  admin: { group: 'Bán hàng', useAsTitle: 'code', defaultColumns: ['code', 'status', 'customerName', 'phone', 'total', 'createdAt'] },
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
    { name: 'code', label: 'Mã đơn', type: 'text', required: true, unique: true, index: true, admin: { readOnly: true } },
    {
      name: 'source',
      label: 'Nguồn',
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
      label: 'Trạng thái',
      type: 'select',
      defaultValue: 'new',
      required: true,
      index: true,
      options: ORDER_STATUS_OPTIONS,
      // Đơn mới cần xác nhận (chú ý), đang xử lý (thông tin), xong (tốt), hủy (trung tính).
      admin: {
        components: {
          Cell: {
            path: '/components/staff/cells/StatusCell#StatusCell',
            clientProps: { tones: { new: 'warn', confirmed: 'info', shipping: 'info', completed: 'ok', cancelled: 'neutral' } },
          },
        },
      },
    },
    { name: 'customerName', label: 'Tên khách', type: 'text', required: true },
    {
      name: 'phone',
      label: 'Số điện thoại',
      type: 'text',
      index: true,
      // Only web checkout must carry a phone; staff-made zalo/store orders may omit it.
      validate: (val: string | null | undefined, { siblingData }: { siblingData: { source?: string } }) =>
        !val && siblingData?.source === 'web' ? 'Vui lòng nhập số điện thoại' : true,
    },
    { name: 'address', label: 'Địa chỉ', type: 'text' },
    { name: 'note', label: 'Ghi chú', type: 'textarea' },
    {
      name: 'payment',
      label: 'Thanh toán',
      type: 'select',
      required: true,
      options: [
        { label: 'Tiền mặt khi nhận hàng', value: 'cod' },
        { label: 'Chuyển khoản', value: 'bank_transfer' },
      ],
    },
    {
      name: 'lines',
      label: 'Dòng hàng',
      labels: { singular: 'Dòng hàng', plural: 'Dòng hàng' },
      type: 'array',
      required: true,
      fields: [
        { name: 'product', label: 'Sản phẩm', type: 'relationship', relationTo: 'products', required: true },
        { name: 'nameSnapshot', label: 'Tên lúc đặt', type: 'text', required: true },
        { name: 'unitPrice', label: 'Đơn giá', type: 'number', required: true, min: 0 },
        { name: 'qty', label: 'Số lượng', type: 'number', required: true, min: 1 },
        // Snapshot when the line is made or its product changes (product rate, else the default table); never recomputed otherwise.
        { name: 'vatRate', label: 'Thuế suất GTGT (%)', type: 'number', validate: validateVatRate, admin: { readOnly: true } },
      ],
    },
    { name: 'subtotal', label: 'Tạm tính', type: 'number', admin: { readOnly: true } },
    { name: 'total', label: 'Tổng cộng', type: 'number', admin: { readOnly: true, components: { Cell: '/components/staff/cells/MoneyCell#MoneyCell' } } },
    { name: 'trackingCode', label: 'Mã vận đơn', type: 'text' },
    {
      name: 'notifyStatus',
      label: 'Báo đơn',
      type: 'select',
      defaultValue: 'pending',
      // Written only by notifyNewOrder (a one-column SQL update): a staff save must not put back the value it loaded.
      access: { create: () => false, update: () => false },
      admin: { readOnly: true },
      options: [
        { label: 'Đang chờ', value: 'pending' },
        { label: 'Đã báo Zalo', value: 'zalo_ok' },
        { label: 'Chỉ email', value: 'email_only' },
        { label: 'Lỗi', value: 'failed' },
      ],
    },
    { name: 'idempotencyKey', label: 'Khóa chống gửi trùng', type: 'text', unique: true, index: true, admin: { readOnly: true } },
    { name: 'confirmedAt', label: 'Chốt lúc', type: 'date', admin: { readOnly: true, date: { displayFormat: 'dd/MM/yyyy HH:mm' } } },
    { name: 'cancelledAt', label: 'Hủy lúc', type: 'date', admin: { readOnly: true, date: { displayFormat: 'dd/MM/yyyy HH:mm' } } },
  ],
}
