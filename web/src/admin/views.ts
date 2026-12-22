import type { AdminViewConfig } from 'payload'

const V = '/components/staff/views'

/**
 * Màn hình nghiệp vụ của quản trị (kế hoạch mục 3.2), đăng ký ở `admin.components.views`. Payload khớp đường dẫn
 * theo thứ tự khai báo bằng path-to-regexp (views/Root/isPathMatchingRoute.js); mọi view đều `exact`, nên
 * `/kho/phieu` chỉ là danh sách còn `/kho/phieu/:id` nhận cả `moi` lẫn số.
 * `dashboard` không có `path`: Payload dựng nó ở `/admin` và bọc sẵn DefaultTemplate; các view còn lại tự bọc
 * (StaffView) và tự chặn người chưa đăng nhập (staffCtx).
 * Danh sách cố định từ T3: task sau chỉ thay thân component, không sửa file này. Ngoại lệ: kế hoạch Hộp thư thêm `inbox`.
 */
export const staffViews = {
  dashboard: { Component: `${V}/Overview#Overview` },
  khoPhieu: {
    Component: `${V}/VoucherList#VoucherList`,
    path: '/kho/phieu',
    exact: true,
    meta: { title: 'Phiếu kho' },
  },
  khoPhieuDoc: {
    Component: `${V}/VoucherDocView#VoucherDocView`,
    path: '/kho/phieu/:id',
    exact: true,
    meta: { title: 'Phiếu kho' },
  },
  khoTon: {
    Component: `${V}/StockList#StockList`,
    path: '/kho/ton-kho',
    exact: true,
    meta: { title: 'Tồn kho' },
  },
  khoSo: {
    Component: `${V}/LedgerList#LedgerList`,
    path: '/kho/so-kho',
    exact: true,
    meta: { title: 'Sổ kho' },
  },
  baoCao: {
    Component: `${V}/Reports#Reports`,
    path: '/bao-cao',
    exact: true,
    meta: { title: 'Báo cáo' },
  },
  excel: {
    Component: `${V}/Excel#Excel`,
    path: '/excel',
    exact: true,
    meta: { title: 'Nhập / xuất Excel' },
  },
  taoDon: {
    Component: `${V}/QuickOrderView#QuickOrderView`,
    path: '/tao-don',
    exact: true,
    meta: { title: 'Tạo đơn nhanh' },
  },
  inbox: {
    Component: `${V}/Inbox#Inbox`,
    path: '/hop-thu',
    exact: true,
    meta: { title: 'Hộp thư' },
  },
} satisfies Record<string, AdminViewConfig>
