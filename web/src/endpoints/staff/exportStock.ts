import { notBuilt, staffEndpoint } from './respond'

/** `GET /api/staff/export/ton-kho?filter=&q=&category=&sort=&dir=` → xlsx (nút "Tải Excel" ở Tồn kho). Thân tạm (T3): task sau thay thân `handler`, giữ tên export, đường dẫn và `staffEndpoint`. */
export const staffExportStockEndpoint = staffEndpoint({
  path: '/staff/export/ton-kho',
  method: 'get',
  handler: () => notBuilt(),
})
