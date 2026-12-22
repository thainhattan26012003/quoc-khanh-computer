/**
 * Lệnh của bảng lệnh Ctrl+K: đi tới từng màn hình (`go:`) và vài việc hay làm (`do:`). `keywords` là chữ không dấu
 * người dùng hay gõ cho lệnh đó (tìm cùng tên lệnh, đã bỏ dấu). `href` dưới `/api/` là tải file, không phải trang.
 */
export type Command = { id: string; label: string; href: string; keywords: string }

export const commands: Command[] = [
  {
    id: 'do:new-purchase',
    label: 'Tạo phiếu nhập mua',
    href: '/admin/kho/phieu/moi?type=purchase',
    keywords: 'nm nhap hang hang ve nha cung cap hoa don',
  },
  {
    id: 'do:new-stocktake',
    label: 'Tạo phiếu kiểm kê',
    href: '/admin/kho/phieu/moi?type=stocktake',
    keywords: 'kk dem hang',
  },
  {
    id: 'do:quick-order',
    label: 'Tạo đơn nhanh',
    href: '/admin/tao-don',
    keywords: 'ban hang don moi tai quay',
  },
  {
    id: 'do:export-products',
    label: 'Tải Excel sản phẩm',
    href: '/api/products/export',
    keywords: 'xuat file xlsx gia',
  },
  {
    id: 'go:overview',
    label: 'Tổng quan',
    href: '/admin',
    keywords: 'trang chu dashboard viec hom nay doanh thu',
  },
  {
    id: 'go:orders',
    label: 'Đơn hàng',
    href: '/admin/collections/orders',
    keywords: 'ban hang khach',
  },
  {
    id: 'go:inbox',
    label: 'Hộp thư',
    href: '/admin/hop-thu',
    keywords: 'tin nhan messenger facebook binh luan chat khach hoi bot',
  },
  {
    id: 'go:inquiries',
    label: 'Yêu cầu tư vấn',
    href: '/admin/collections/inquiries',
    keywords: 'khach hoi lien he',
  },
  {
    id: 'go:vouchers',
    label: 'Phiếu kho',
    href: '/admin/kho/phieu',
    keywords: 'chung tu nhap xuat',
  },
  {
    id: 'go:stock',
    label: 'Tồn kho',
    href: '/admin/kho/ton-kho',
    keywords: 'het hang sap het gia von',
  },
  { id: 'go:ledger', label: 'Sổ kho', href: '/admin/kho/so-kho', keywords: 'dong so lich su kho' },
  {
    id: 'go:suppliers',
    label: 'Nhà cung cấp',
    href: '/admin/collections/suppliers',
    keywords: 'ncc',
  },
  {
    id: 'go:reports',
    label: 'Báo cáo kho và lãi gộp',
    href: '/admin/bao-cao',
    keywords: 'nhap xuat ton the kho lai gop bang ke mua vao',
  },
  {
    id: 'go:excel',
    label: 'Nhập / xuất Excel',
    href: '/admin/excel',
    keywords: 'ton dau ky kiem ke file xlsx',
  },
  {
    id: 'go:products',
    label: 'Sản phẩm',
    href: '/admin/collections/products',
    keywords: 'hang hoa',
  },
  {
    id: 'go:categories',
    label: 'Danh mục',
    href: '/admin/collections/categories',
    keywords: 'nhom hang',
  },
  { id: 'go:brands', label: 'Hãng', href: '/admin/collections/brands', keywords: 'thuong hieu' },
  { id: 'go:media', label: 'Ảnh', href: '/admin/collections/media', keywords: 'hinh anh' },
  { id: 'go:posts', label: 'Bài viết', href: '/admin/collections/posts', keywords: 'tin tuc blog' },
  { id: 'go:pages', label: 'Trang', href: '/admin/collections/pages', keywords: 'noi dung' },
  {
    id: 'go:settings',
    label: 'Cài đặt cửa hàng',
    href: '/admin/globals/site-settings',
    keywords: 'khoa so thong tin cua hang',
  },
  {
    id: 'go:users',
    label: 'Người dùng',
    href: '/admin/collections/users',
    keywords: 'nhan vien tai khoan',
  },
  {
    id: 'go:audit-logs',
    label: 'Nhật ký sửa đổi',
    href: '/admin/collections/audit-logs',
    keywords: 'lich su ai sua',
  },
]

/** Phần quyền cần để lọc lệnh: như menu trái (navGroupsFor), lệnh tới collection/global chỉ hiện khi được đọc nó. */
export type CommandPermissions =
  | {
      collections?: Partial<Record<string, { read?: unknown } | undefined>>
      globals?: Partial<Record<string, { read?: unknown } | undefined>>
    }
  | undefined

const TARGET = /^\/admin\/(collections|globals)\/([^/?#]+)/

/** Các lệnh người dùng hiện tại được thấy. Chưa có quyền (chưa nạp) thì ẩn mọi lệnh tới collection/global. */
export function commandsFor(permissions: CommandPermissions): Command[] {
  return commands.filter((c) => {
    const m = TARGET.exec(c.href)
    if (!m) return true
    const group = m[1] === 'collections' ? permissions?.collections : permissions?.globals
    return Boolean(group?.[m[2]]?.read)
  })
}
