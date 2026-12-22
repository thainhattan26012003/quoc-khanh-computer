'use client'

import {
  Article,
  BookOpen,
  ChartBar,
  ChatCircleText,
  ChatsCircle,
  ClipboardText,
  ClockCounterClockwise,
  File,
  FileXls,
  FolderSimple,
  House,
  ImageSquare,
  Key,
  Lightning,
  MagnifyingGlass,
  Medal,
  Package,
  Receipt,
  SignOut,
  SlidersHorizontal,
  ArrowSquareOut,
  Tag,
  Truck,
  Users,
  X,
} from '@phosphor-icons/react/dist/ssr'
import type { Icon } from '@phosphor-icons/react'
import { useNav } from '@payloadcms/ui'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

import { LogoMark } from '@/components/store/LogoMark'
import type { Todo } from '@/lib/staff/todo'

import { useCommandPalette } from './CommandPalette'
import { badgeLabel, NavBadge, useStaffTodo, type BadgeTone } from './NavBadges'
import styles from './StaffNav.module.css'

const ICONS = {
  house: House,
  receipt: Receipt,
  inbox: ChatsCircle,
  bolt: Lightning,
  chat: ChatCircleText,
  clipboard: ClipboardText,
  package: Package,
  book: BookOpen,
  truck: Truck,
  chart: ChartBar,
  excel: FileXls,
  tag: Tag,
  folder: FolderSimple,
  medal: Medal,
  image: ImageSquare,
  article: Article,
  file: File,
  sliders: SlidersHorizontal,
  users: Users,
  clock: ClockCounterClockwise,
  key: Key,
} satisfies Record<string, Icon>

type BadgeKey = 'newOrders' | 'inboxWaiting' | 'draftVouchers' | 'stockAlerts'

export type NavItem = {
  key: string
  label: string
  icon: keyof typeof ICONS
  href: string
  badge?: BadgeKey
}
export type NavGroup = { label: string | null; items: NavItem[] }

const BADGES: Record<
  BadgeKey,
  { tone: BadgeTone; count: (t: Todo) => number; suffix: string }
> = {
  newOrders: { tone: 'info', count: (t) => t.newOrders, suffix: 'đơn mới' },
  inboxWaiting: { tone: 'warn', count: (t) => t.inboxWaiting, suffix: 'hội thoại chờ' },
  draftVouchers: { tone: 'warn', count: (t) => t.draftVouchers, suffix: 'phiếu nháp' },
  stockAlerts: { tone: 'warn', count: (t) => t.lowStock + t.outOfStock, suffix: 'mã sắp hết hoặc hết hàng' },
}

/** Dưới mốc này menu là ngăn kéo (kế hoạch mục 4.6); từ mốc này trở lên menu luôn hiện. */
const DRAWER_QUERY = '(max-width: 1023px)'

/** Mục đang mở: trùng đường dẫn hoặc là trang con của nó (/admin/kho/phieu/12 thuộc Phiếu kho). Tổng quan chỉ khớp đúng. */
function isActive(pathname: string, href: string, adminRoute: string): boolean {
  if (href === adminRoute) return pathname === href || pathname === `${href}/`
  return pathname === href || pathname.startsWith(`${href}/`)
}

function useIsDrawer(): boolean {
  const [drawer, setDrawer] = useState(false)
  useLayoutEffect(() => {
    const mq = window.matchMedia(DRAWER_QUERY)
    const sync = () => setDrawer(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])
  return drawer
}

/** Phần tử đang thật sự hiện trên màn hình (có kích thước, không ẩn bằng visibility/opacity). */
const onScreen = (el: HTMLElement) => {
  const r = el.getBoundingClientRect()
  return el.isConnected && r.width > 0 && r.height > 0 && el.checkVisibility({ visibilityProperty: true, opacityProperty: true })
}

/**
 * Nút mở menu của Payload (thanh trên điện thoại, hoặc nút cạnh menu ở 769–1023px): trả tiêu điểm về đó khi đóng.
 * Ưu tiên đúng nút đã mở ngăn kéo (`opener`); không còn thì nút mở menu đầu tiên đang hiện.
 */
function focusNavToggler(opener: HTMLElement | null) {
  if (opener && opener.matches('.nav-toggler') && onScreen(opener)) {
    opener.focus()
    return
  }
  const togglers = document.querySelectorAll<HTMLElement>(
    '.app-header__mobile-nav-toggler, .template-default__nav-toggler',
  )
  for (const t of togglers) {
    if (onScreen(t)) {
      t.focus()
      return
    }
  }
}

type Props = {
  groups: NavGroup[]
  adminRoute: string
  logoutHref: string
  userName: string
  beforeNav: ReactNode
  beforeNavLinks: ReactNode
  afterNavLinks: ReactNode
  afterNav: ReactNode
  /** admin.components.logout.Button nếu có; không có thì dùng nút "Đăng xuất" của menu. */
  logoutButton: ReactNode
}

/**
 * Khung menu trái. Dựng lại NavWrapper của Payload (elements/Nav/NavWrapper) bằng `useNav`: Payload đóng menu mặc định
 * ở màn hình ≤ 1440px và NavWrapper khóa (`inert`) menu khi đóng, còn ở đây menu luôn hiện từ 1024px. Dưới 1024px
 * menu là ngăn kéo theo trạng thái `navOpen` của Payload, mở bằng nút menu của Payload; bấm một mục, bấm nền mờ hoặc
 * Esc thì đóng.
 */
export function StaffNavClient({
  groups,
  adminRoute,
  logoutHref,
  userName,
  beforeNav,
  beforeNavLinks,
  afterNavLinks,
  afterNav,
  logoutButton,
}: Props) {
  const pathname = usePathname()
  const { hydrated, navOpen, navRef, setNavOpen } = useNav()
  const drawer = useIsDrawer()
  const palette = useCommandPalette()
  const todo = useStaffTodo()
  const firstLink = useRef<HTMLAnchorElement>(null)
  const asideRef = useRef<HTMLElement>(null)
  const scrimRef = useRef<HTMLDivElement>(null)
  const refocusToggler = useRef(false)
  /** Nút đã mở ngăn kéo (tiêu điểm lúc mở), để Esc/"Đóng menu" trả tiêu điểm về đúng nút đó. */
  const opener = useRef<HTMLElement | null>(null)
  // Trước khi hydrate, Payload chưa đọc xong trạng thái menu: ngăn kéo luôn đóng để không nháy mở trên điện thoại.
  const open = drawer && hydrated && navOpen

  useEffect(() => {
    if (!open) return
    const el = document.activeElement
    opener.current = el instanceof HTMLElement ? (el.closest<HTMLElement>('.nav-toggler') ?? null) : null
    firstLink.current?.focus()
  }, [open])

  // Ngăn kéo mở: phần trang phía sau thành `inert` (Tab không đi ra sau nền mờ, trình đọc màn hình chỉ thấy menu).
  // Đi từ menu lên tới body, khóa mọi anh em của từng cấp, trừ nền mờ (bấm vào nó để đóng). Đóng thì mở khóa đúng
  // những phần tử đã khóa.
  useEffect(() => {
    const aside = asideRef.current
    if (!open || !aside) return
    const locked: Element[] = []
    for (let el: Element = aside; el.parentElement && el !== document.body; el = el.parentElement) {
      for (const sib of Array.from(el.parentElement.children)) {
        if (sib === el || sib === scrimRef.current || sib.hasAttribute('inert') || sib.tagName === 'SCRIPT' || sib.tagName === 'STYLE') continue
        sib.setAttribute('inert', '')
        locked.push(sib)
      }
    }
    return () => {
      locked.forEach((sib) => sib.removeAttribute('inert'))
      // Đóng bằng Esc hoặc nút "Đóng menu": trả tiêu điểm về nút mở menu. Chỉ làm được khi nút đó hết inert, nên đợi
      // qua lượt vẽ kế (sau khi mọi effect của lần đóng, kể cả của Payload, đã chạy).
      if (refocusToggler.current) {
        refocusToggler.current = false
        requestAnimationFrame(() => focusNavToggler(opener.current))
      }
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        refocusToggler.current = true
        setNavOpen(false)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, setNavOpen])

  const closeDrawer = () => {
    if (drawer) setNavOpen(false)
  }

  const initial = userName.trim().split(/\s+/).pop()?.charAt(0).toUpperCase() ?? ''
  const firstKey = groups[0]?.items[0]?.key

  return (
    <>
      <div
        ref={scrimRef}
        className={styles.scrim}
        data-open={open || undefined}
        onClick={closeDrawer}
        aria-hidden="true"
      />
      <aside
        ref={asideRef}
        className={styles.nav}
        data-open={open || undefined}
        inert={drawer && !open ? true : undefined}
      >
        <div className={styles.scroll} ref={navRef}>
          {beforeNav}
          <div className={styles.top}>
            <Link href={adminRoute} className={styles.brand} onClick={closeDrawer}>
              <LogoMark className={styles.logo} />
              <span>Quốc Khánh Computer</span>
            </Link>
            {drawer && (
              <button
                type="button"
                className={styles.close}
                onClick={() => {
                  refocusToggler.current = true
                  setNavOpen(false)
                }}
                aria-label="Đóng menu"
              >
                <X size={20} aria-hidden="true" />
              </button>
            )}
          </div>
          <button
            type="button"
            className={styles.search}
            onClick={() => {
              closeDrawer()
              palette.openPalette()
            }}
            aria-haspopup="dialog"
            aria-keyshortcuts="Control+K Meta+K"
          >
            <MagnifyingGlass size={16} aria-hidden="true" />
            <span className={styles.searchText}>Tìm mã hàng, số phiếu, mã đơn…</span>
            <kbd className={styles.kbd} aria-hidden="true">
              Ctrl K
            </kbd>
          </button>
          <nav className={styles.links} aria-label="Quản trị">
            {beforeNavLinks}
            {groups.map((g, gi) => (
              <div key={g.label ?? gi} className={g.label ? styles.group : undefined}>
                {g.label && (
                  <h2 className={styles.groupLabel} id={`nav-group-${gi}`}>
                    {g.label}
                  </h2>
                )}
                <ul
                  className={styles.list}
                  aria-labelledby={g.label ? `nav-group-${gi}` : undefined}
                >
                  {g.items.map((item) => {
                    const ItemIcon = ICONS[item.icon]
                    const active = isActive(pathname, item.href, adminRoute)
                    const badge = item.badge ? BADGES[item.badge] : null
                    const count = badge && todo ? badge.count(todo) : 0
                    const shown = badge && count > 0
                    return (
                      <li key={item.key}>
                        <Link
                          ref={item.key === firstKey ? firstLink : undefined}
                          href={item.href}
                          className={styles.item}
                          aria-current={active ? 'page' : undefined}
                          aria-label={shown ? badgeLabel(item.label, count, badge.suffix) : undefined}
                          onClick={closeDrawer}
                          prefetch={false}
                        >
                          <ItemIcon size={20} className={styles.icon} aria-hidden="true" />
                          <span className={styles.label}>{item.label}</span>
                          {/* Khoảng trắng: chữ nhìn thấy đọc là "Phiếu kho 2", nằm trong tên "Phiếu kho, 2 phiếu nháp". */}
                          {shown && ' '}
                          {shown && <NavBadge count={count} tone={badge.tone} />}
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
            {afterNavLinks}
          </nav>
          <div className={styles.foot}>
            <Link
              href="/"
              target="_blank"
              rel="noopener"
              className={styles.item}
              prefetch={false}
              aria-label="Xem trang khách (mở tab mới)"
            >
              <ArrowSquareOut size={20} className={styles.icon} aria-hidden="true" />
              <span className={styles.label}>Xem trang khách</span>
            </Link>
            <div className={styles.user}>
              <span className={styles.avatar} aria-hidden="true">
                {initial}
              </span>
              <span className={styles.userName}>{userName}</span>
              {logoutButton ?? (
                <Link href={logoutHref} className={styles.logout} prefetch={false}>
                  <SignOut size={16} aria-hidden="true" />
                  Đăng xuất
                </Link>
              )}
            </div>
          </div>
          {afterNav}
        </div>
      </aside>
    </>
  )
}
