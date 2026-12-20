import {
  ArrowDownLeft,
  ArrowUpRight,
  Article,
  BookOpen,
  CaretRight,
  ChartBar,
  ChatCircleText,
  ClipboardText,
  ClockCounterClockwise,
  DownloadSimple,
  Equals,
  File,
  FileXls,
  FolderSimple,
  House,
  ImageSquare,
  Lightning,
  Medal,
  Package,
  Plus,
  Receipt,
  SlidersHorizontal,
  Tag,
  Truck,
  Users,
} from '@phosphor-icons/react/dist/ssr'
import type { Icon } from '@phosphor-icons/react'
import type { ReactNode } from 'react'

import { StatusBadge, type Tone } from '@/components/staff/ui/StatusBadge'
import { VoucherStatus } from '@/components/staff/ui/VoucherStatus'
import { ORDER_STATUS_LABEL } from '@/lib/domain/orderStatus'
import type { OrderStatus } from '@/lib/domain/types'
import { VOUCHER_TYPES } from '@/lib/inventory/voucherTypes'
import type { ProductIndexItem } from '@/lib/staff/productIndex'
import type { StaffSearch } from '@/lib/staff/search'

import type { Command } from '../commands'
import styles from '../CommandPalette.module.css'
import { stockLevel } from './localSearch'

// Một mục của bảng lệnh: nơi tới, tên cho trình đọc màn hình, cách vẽ.
export type Option = { key: string; href: string; label: string; node: ReactNode }
export type Group = { key: string; title: string; options: Option[] }

const COMMAND_ICONS: Record<string, Icon> = {
  'do:new-purchase': Plus,
  'do:new-stocktake': Plus,
  'do:quick-order': Lightning,
  'do:export-products': DownloadSimple,
  'go:overview': House,
  'go:orders': Receipt,
  'go:inquiries': ChatCircleText,
  'go:vouchers': ClipboardText,
  'go:stock': Package,
  'go:ledger': BookOpen,
  'go:suppliers': Truck,
  'go:reports': ChartBar,
  'go:excel': FileXls,
  'go:products': Tag,
  'go:categories': FolderSimple,
  'go:brands': Medal,
  'go:media': ImageSquare,
  'go:posts': Article,
  'go:pages': File,
  'go:settings': SlidersHorizontal,
  'go:users': Users,
  'go:audit-logs': ClockCounterClockwise,
}

const ORDER_TONE: Record<OrderStatus, Tone> = {
  new: 'info',
  confirmed: 'info',
  shipping: 'warn',
  completed: 'ok',
  cancelled: 'neutral',
}

function Row({
  icon: I,
  tint,
  title,
  sub,
  meta,
}: {
  icon: Icon
  tint?: 'in' | 'out' | 'set' | 'act'
  title: ReactNode
  sub?: ReactNode
  meta?: ReactNode
}) {
  return (
    <>
      <span className={styles.ic} data-tint={tint}>
        <I size={20} aria-hidden="true" />
      </span>
      <span className={styles.main}>
        <span className={styles.title}>{title}</span>
        {sub && <span className={styles.sub}>{sub}</span>}
      </span>
      {meta && <span className={styles.meta}>{meta}</span>}
      <kbd className={styles.enter} aria-hidden="true">
        Enter
      </kbd>
    </>
  )
}

export const commandOption = (c: Command): Option => ({
  key: c.id,
  href: c.href,
  label: c.label,
  node: (
    <Row
      icon={COMMAND_ICONS[c.id] ?? CaretRight}
      tint={c.id.startsWith('do:') ? 'act' : undefined}
      title={c.label}
    />
  ),
})

export const productOption = (p: ProductIndexItem): Option => {
  const s = stockLevel(p.stockQty)
  return {
    key: `p${p.id}`,
    href: `/admin/kho/ton-kho?q=${encodeURIComponent(p.sku)}`,
    label: `${p.sku} ${p.name}, ${s.text}`,
    node: (
      <Row
        icon={Tag}
        title={<span className={styles.mono}>{p.sku}</span>}
        sub={p.name}
        meta={<StatusBadge tone={s.tone}>{s.text}</StatusBadge>}
      />
    ),
  }
}

/** Nhóm "Phiếu kho", "Đơn hàng", "Nhà cung cấp" từ `/api/staff/search`; nhóm rỗng bị bỏ. */
export function remoteGroups(data: StaffSearch): Group[] {
  const groups: Group[] = [
    {
      key: 'vouchers',
      title: 'Phiếu kho',
      options: data.vouchers.map((v) => {
        const t = VOUCHER_TYPES[v.type]
        const icon =
          t.direction === 'in' ? ArrowDownLeft : t.direction === 'out' ? ArrowUpRight : Equals
        return {
          key: `v${v.id}`,
          href: `/admin/kho/phieu/${v.id}`,
          label: `Phiếu ${v.code}, ${t.label}`,
          node: (
            <Row
              icon={icon}
              tint={t.direction}
              title={<span className={styles.mono}>{v.code}</span>}
              sub={t.label}
              meta={<VoucherStatus status={v.status} />}
            />
          ),
        }
      }),
    },
    {
      key: 'orders',
      title: 'Đơn hàng',
      options: data.orders.map((o) => {
        const label = ORDER_STATUS_LABEL[o.status as OrderStatus] ?? o.status
        return {
          key: `o${o.id}`,
          href: `/admin/collections/orders/${o.id}`,
          label: `Đơn ${o.code}, ${o.customerName}, ${label}`,
          node: (
            <Row
              icon={Receipt}
              title={<span className={styles.mono}>{o.code}</span>}
              sub={o.customerName}
              meta={
                <StatusBadge tone={ORDER_TONE[o.status as OrderStatus] ?? 'neutral'}>
                  {label}
                </StatusBadge>
              }
            />
          ),
        }
      }),
    },
    {
      key: 'suppliers',
      title: 'Nhà cung cấp',
      options: data.suppliers.map((s) => ({
        key: `s${s.id}`,
        href: `/admin/collections/suppliers/${s.id}`,
        label: `Nhà cung cấp ${s.name}`,
        node: <Row icon={Truck} title={s.name} />,
      })),
    },
  ]
  return groups.filter((g) => g.options.length > 0)
}
