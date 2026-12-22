import type { CollectionConfig } from 'payload'

import { loggedIn } from './access'

/** Một khách ở một kênh = một hội thoại. Chỉ mã server ghi (overrideAccess), nhân viên đọc. */
export const Conversations: CollectionConfig = {
  slug: 'conversations',
  labels: { singular: 'Hội thoại', plural: 'Hội thoại' },
  admin: { group: 'Hộp thư', hidden: true, useAsTitle: 'customerName' },
  access: { read: loggedIn, create: () => false, update: () => false, delete: () => false },
  fields: [
    { name: 'key', label: 'Khóa', type: 'text', required: true, unique: true },
    {
      name: 'channel',
      label: 'Kênh',
      type: 'select',
      required: true,
      index: true,
      options: [
        { label: 'Messenger', value: 'messenger' },
        { label: 'Bình luận', value: 'comment' },
        { label: 'Chat web', value: 'web' },
      ],
    },
    { name: 'externalId', label: 'Mã bên ngoài', type: 'text', required: true },
    { name: 'customerId', label: 'Mã khách', type: 'text' },
    { name: 'customerName', label: 'Tên khách', type: 'text' },
    {
      name: 'status',
      label: 'Trạng thái',
      type: 'select',
      defaultValue: 'bot',
      index: true,
      options: [
        { label: 'Bot đang trả lời', value: 'bot' },
        { label: 'Chờ người', value: 'waiting' },
        { label: 'Xong', value: 'done' },
      ],
    },
    { name: 'handoffReason', label: 'Lý do chuyển người', type: 'text' },
    { name: 'botPausedUntil', label: 'Bot tạm dừng đến', type: 'date' },
    { name: 'botLockUntil', label: 'Bot đang soạn đến', type: 'date' },
    { name: 'lastInboundAt', label: 'Tin khách cuối lúc', type: 'date', index: true },
    { name: 'lastMessageAt', label: 'Tin cuối lúc', type: 'date', index: true },
    {
      name: 'post',
      label: 'Bài viết',
      type: 'group',
      fields: [
        { name: 'platformPostId', label: 'Mã bài viết', type: 'text' },
        { name: 'content', label: 'Nội dung bài', type: 'textarea' },
        { name: 'permalink', label: 'Liên kết bài', type: 'text' },
      ],
    },
    // Chỉ để xem: đã nhắn riêng ít nhất một bình luận của chuỗi. Quyền nhắn riêng tính theo từng bình luận
    // (`privateReplyUsed` trong lib/inbox/store.ts), không đọc ô này.
    { name: 'privateReplySent', label: 'Đã nhắn riêng (ít nhất một bình luận)', type: 'checkbox' },
    { name: 'ipHash', label: 'Dấu IP', type: 'text' },
  ],
}
