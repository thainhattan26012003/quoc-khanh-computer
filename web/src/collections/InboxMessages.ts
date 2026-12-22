import type { CollectionConfig } from 'payload'

import { loggedIn } from './access'

/** Từng tin trong một hội thoại. Chỉ mã server ghi (overrideAccess), nhân viên đọc. */
export const InboxMessages: CollectionConfig = {
  slug: 'inbox-messages',
  labels: { singular: 'Tin hộp thư', plural: 'Tin hộp thư' },
  admin: { group: 'Hộp thư', hidden: true },
  access: { read: loggedIn, create: () => false, update: () => false, delete: () => false },
  fields: [
    { name: 'conversation', label: 'Hội thoại', type: 'relationship', relationTo: 'conversations', required: true, index: true },
    {
      name: 'sender',
      label: 'Người gửi',
      type: 'select',
      required: true,
      options: [
        { label: 'Khách', value: 'customer' },
        { label: 'Bot', value: 'bot' },
        { label: 'Nhân viên (Hộp thư)', value: 'staff_inbox' },
        { label: 'Nhân viên (app Meta)', value: 'staff_app' },
      ],
    },
    { name: 'text', label: 'Nội dung', type: 'textarea' },
    { name: 'hasAttachment', label: 'Có tệp đính kèm', type: 'checkbox' },
    // unique + không required: Postgres cho nhiều hàng NULL.
    { name: 'externalId', label: 'Mã bên ngoài', type: 'text', unique: true },
    { name: 'authorId', label: 'Mã người gửi', type: 'text' },
    { name: 'replyToExternalId', label: 'Trả lời tin', type: 'text' },
    // Tin nhắn riêng cho người viết bình luận `replyToExternalId` (bot hay Hộp thư). Meta chỉ cho một tin mỗi bình luận.
    { name: 'isPrivate', label: 'Nhắn riêng', type: 'checkbox', defaultValue: false },
    { name: 'staffUser', label: 'Nhân viên', type: 'relationship', relationTo: 'users' },
    { name: 'error', label: 'Lỗi gửi', type: 'text' },
    { name: 'sentAt', label: 'Gửi lúc', type: 'date', required: true, index: true },
  ],
}
