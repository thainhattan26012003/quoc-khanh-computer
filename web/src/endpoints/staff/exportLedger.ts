import { notBuilt, staffEndpoint } from './respond'

/** `GET /api/staff/export/so-kho?from=&to=&product=&reason=&code=&cancelled=` → xlsx, quá 20.000 dòng thì `tooLarge` (nút "Tải Excel" ở Sổ kho). Thân tạm (T3): task sau thay thân `handler`, giữ tên export, đường dẫn và `staffEndpoint`. */
export const staffExportLedgerEndpoint = staffEndpoint({
  path: '/staff/export/so-kho',
  method: 'get',
  handler: () => notBuilt(),
})
