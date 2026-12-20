import { loadTodo } from '@/lib/staff/todo'
import { staffEndpoint, staffJson } from './respond'

/** `GET /api/staff/todo` → `Todo`: huy hiệu ở menu trái (gọi khi mở trang và mỗi 60 giây khi tab đang hiện). */
export const staffTodoEndpoint = staffEndpoint({
  path: '/staff/todo',
  method: 'get',
  handler: async (req) => staffJson(await loadTodo(req.payload, new Date())),
})
