import { notBuilt, staffEndpoint } from './respond'

/** `GET /api/staff/search?q=` → `StaffSearch` (bảng lệnh Ctrl+K). Thân tạm (T3): task sau thay thân `handler`, giữ tên export, đường dẫn và `staffEndpoint`. */
export const staffSearchEndpoint = staffEndpoint({
  path: '/staff/search',
  method: 'get',
  handler: () => notBuilt(),
})
