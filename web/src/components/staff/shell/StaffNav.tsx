import { RenderServerComponent } from '@payloadcms/ui/elements/RenderServerComponent'
import type {
  CollectionSlug,
  GlobalSlug,
  PayloadComponent,
  SanitizedPermissions,
  ServerProps,
} from 'payload'
import { formatAdminURL } from 'payload/shared'

import { StaffNavClient, type NavGroup, type NavItem } from './StaffNav.client'

/** Mục menu trước khi lọc quyền: mục trỏ tới collection/global chỉ hiện khi người dùng được đọc nó. */
type ItemDef = Omit<NavItem, 'href'> & {
  href?: '' | `/${string}`
  collection?: CollectionSlug
  global?: GlobalSlug
}

const GROUPS: { label: string | null; items: ItemDef[] }[] = [
  { label: null, items: [{ key: 'overview', label: 'Tổng quan', icon: 'house', href: '' }] },
  {
    label: 'Bán hàng',
    items: [
      {
        key: 'orders',
        label: 'Đơn hàng',
        icon: 'receipt',
        collection: 'orders',
        badge: 'newOrders',
      },
      { key: 'inbox', label: 'Hộp thư', icon: 'inbox', href: '/hop-thu', badge: 'inboxWaiting' },
      { key: 'quick-order', label: 'Tạo đơn nhanh', icon: 'bolt', href: '/tao-don' },
      { key: 'inquiries', label: 'Yêu cầu tư vấn', icon: 'chat', collection: 'inquiries' },
    ],
  },
  {
    label: 'Kho',
    items: [
      {
        key: 'vouchers',
        label: 'Phiếu kho',
        icon: 'clipboard',
        href: '/kho/phieu',
        badge: 'draftVouchers',
      },
      {
        key: 'stock',
        label: 'Tồn kho',
        icon: 'package',
        href: '/kho/ton-kho',
        badge: 'stockAlerts',
      },
      { key: 'ledger', label: 'Sổ kho', icon: 'book', href: '/kho/so-kho' },
      { key: 'suppliers', label: 'Nhà cung cấp', icon: 'truck', collection: 'suppliers' },
    ],
  },
  {
    label: 'Báo cáo',
    items: [
      { key: 'reports', label: 'Báo cáo kho và lãi gộp', icon: 'chart', href: '/bao-cao' },
      { key: 'excel', label: 'Nhập / xuất Excel', icon: 'excel', href: '/excel' },
    ],
  },
  {
    label: 'Hàng hóa',
    items: [
      { key: 'products', label: 'Sản phẩm', icon: 'tag', collection: 'products' },
      { key: 'categories', label: 'Danh mục', icon: 'folder', collection: 'categories' },
      { key: 'brands', label: 'Hãng', icon: 'medal', collection: 'brands' },
      { key: 'media', label: 'Ảnh', icon: 'image', collection: 'media' },
    ],
  },
  {
    label: 'Nội dung',
    items: [
      { key: 'posts', label: 'Bài viết', icon: 'article', collection: 'posts' },
      { key: 'pages', label: 'Trang', icon: 'file', collection: 'pages' },
    ],
  },
  {
    label: 'Hệ thống',
    items: [
      { key: 'settings', label: 'Cài đặt cửa hàng', icon: 'sliders', global: 'site-settings' },
      { key: 'users', label: 'Người dùng', icon: 'users', collection: 'users' },
      { key: 'audit-logs', label: 'Nhật ký sửa đổi', icon: 'clock', collection: 'audit-logs' },
      // request-logs có access.read = false (chỉ server ghi): mục này tự ẩn cho tới khi có người được đọc.
      { key: 'request-logs', label: 'Nhật ký truy cập', icon: 'key', collection: 'request-logs' },
    ],
  },
]

/** Nhóm menu cho người dùng hiện tại: bỏ mục không có quyền đọc, bỏ nhóm rỗng. */
export function navGroupsFor(
  permissions: SanitizedPermissions | undefined,
  adminRoute: string,
): NavGroup[] {
  const can = (d: ItemDef) =>
    d.collection
      ? Boolean(permissions?.collections?.[d.collection]?.read)
      : d.global
        ? Boolean(permissions?.globals?.[d.global]?.read)
        : true
  const pathOf = (d: ItemDef): ItemDef['href'] =>
    d.collection ? `/collections/${d.collection}` : d.global ? `/globals/${d.global}` : d.href
  return GROUPS.map((g) => ({
    label: g.label,
    items: g.items.filter(can).map((d) => ({
      key: d.key,
      label: d.label,
      icon: d.icon,
      badge: d.badge,
      href: formatAdminURL({ adminRoute, path: pathOf(d) }),
    })),
  })).filter((g) => g.items.length > 0)
}

type Props = ServerProps & { permissions?: SanitizedPermissions }

/**
 * Menu trái của quản trị (admin.components.Nav), thay DefaultNav của Payload (elements/Nav/index.js) bằng danh sách mục
 * cố định theo kế hoạch mục 4.6. Giữ các chỗ cắm của Payload: beforeNav, beforeNavLinks, afterNavLinks, afterNav,
 * logout.Button.
 */
export function StaffNav(props: Props) {
  const { payload, permissions, user, i18n, locale, params, searchParams } = props
  if (!payload?.config) return null
  const { admin, routes } = payload.config
  const { afterNav, afterNavLinks, beforeNav, beforeNavLinks, logout } = admin.components ?? {}
  const serverProps = { i18n, locale, params, payload, permissions, searchParams, user }
  const render = (Component: PayloadComponent | PayloadComponent[] | undefined) =>
    Component
      ? RenderServerComponent({ Component, importMap: payload.importMap, serverProps })
      : null

  const name = (typeof user?.name === 'string' && user.name.trim()) || user?.email || ''
  return (
    <StaffNavClient
      groups={navGroupsFor(permissions, routes.admin)}
      adminRoute={routes.admin}
      logoutHref={formatAdminURL({
        adminRoute: routes.admin,
        path: admin.routes.logout as `/${string}`,
      })}
      userName={name}
      beforeNav={render(beforeNav)}
      beforeNavLinks={render(beforeNavLinks)}
      afterNavLinks={render(afterNavLinks)}
      afterNav={render(afterNav)}
      logoutButton={render(logout?.Button)}
    />
  )
}
