import type { Endpoint } from 'payload'

import { loadTodo } from '@/lib/staff/todo'
import { staffJson, unauthorized } from './respond'

/** `GET /api/staff/todo` → `Todo`: huy hiệu ở menu trái (gọi khi mở trang và mỗi 60 giây khi tab đang hiện). */
export const staffTodoEndpoint: Endpoint = {
  path: '/staff/todo',
  method: 'get',
  handler: async (req) => {
    if (!req.user) return unauthorized()
    return staffJson(await loadTodo(req.payload, new Date()))
  },
}
