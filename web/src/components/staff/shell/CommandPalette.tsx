'use client'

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
  MagnifyingGlass,
  Medal,
  Package,
  Plus,
  Receipt,
  SlidersHorizontal,
  Tag,
  Truck,
  Users,
  WarningCircle,
  X,
} from '@phosphor-icons/react/dist/ssr'
import type { Icon } from '@phosphor-icons/react'
import { useAuth } from '@payloadcms/ui'
import Fuse from 'fuse.js'
import { useRouter } from 'next/navigation'
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { qty } from '@/components/staff/ui/fmt'
import { StatusBadge, type Tone } from '@/components/staff/ui/StatusBadge'
import { VoucherStatus } from '@/components/staff/ui/VoucherStatus'
import { stripVietnamese } from '@/lib/domain/text'
import { ORDER_STATUS_LABEL } from '@/lib/domain/orderStatus'
import type { OrderStatus } from '@/lib/domain/types'
import { VOUCHER_TYPES } from '@/lib/inventory/voucherTypes'
import type { ProductIndexItem } from '@/lib/staff/productIndex'
import type { StaffSearch } from '@/lib/staff/search'

import { commands, type Command } from './commands'
import styles from './CommandPalette.module.css'

/**
 * Hợp đồng mở/đóng bảng lệnh (Ctrl+K), dùng chung cho nút tìm ở menu trái và mọi chỗ khác:
 * - `useCommandPalette()` trả `{ isOpen, openPalette, closePalette }`; `openPalette(query?)` mở bảng, `query` điền sẵn
 *   vào ô tìm (lấy lại qua `initialQuery`).
 * - Ctrl+K (Cmd+K trên Mac) ở bất cứ đâu trong quản trị: mở, hoặc đóng nếu đang mở; bỏ qua nếu sự kiện đã bị
 *   `preventDefault()` ở chỗ khác. Phím `/` cũng mở, trừ khi đang gõ trong ô nhập.
 * Provider đứng ở `admin.components.providers` nên bọc cả menu trái lẫn màn hình. Chưa đăng nhập thì phím tắt không mở.
 */
export type CommandPaletteApi = {
  isOpen: boolean
  /** Chữ điền sẵn khi mở (mặc định rỗng). */
  initialQuery: string
  openPalette: (query?: string) => void
  closePalette: () => void
}

const PaletteContext = createContext<CommandPaletteApi | null>(null)

export function useCommandPalette(): CommandPaletteApi {
  const api = use(PaletteContext)
  if (!api)
    throw new Error('useCommandPalette phải nằm trong CommandPalette (admin.components.providers)')
  return api
}

type IndexState = { status: 'idle' | 'loading' | 'error' | 'ready'; items: ProductIndexItem[] }

const isEditable = (t: EventTarget | null) =>
  t instanceof HTMLElement &&
  (t.isContentEditable ||
    t.tagName === 'INPUT' ||
    t.tagName === 'TEXTAREA' ||
    t.tagName === 'SELECT')

export function CommandPalette({ children }: { children?: ReactNode }) {
  const { user } = useAuth()
  const [isOpen, setOpen] = useState(false)
  const [initialQuery, setInitialQuery] = useState('')
  const [index, setIndex] = useState<IndexState>({ status: 'idle', items: [] })
  // Chỗ có tiêu điểm lúc mở: đóng bảng thì trả tiêu điểm về đó.
  const returnFocus = useRef<HTMLElement | null>(null)
  const live = useRef({ isOpen, signedIn: Boolean(user), indexStatus: index.status })
  useEffect(() => {
    live.current = { isOpen, signedIn: Boolean(user), indexStatus: index.status }
  })

  // Danh mục sản phẩm: nạp lần đầu mở bảng (lỗi thì nạp lại ở lần mở sau hoặc khi bấm "Thử lại"), giữ cho các lần mở sau.
  const loadIndex = useCallback(async () => {
    const st = live.current.indexStatus
    if (st === 'loading' || st === 'ready') return
    live.current.indexStatus = 'loading'
    setIndex((s) => ({ ...s, status: 'loading' }))
    try {
      const res = await fetch('/api/staff/products-index', {
        credentials: 'same-origin',
        cache: 'no-store',
      })
      if (!res.ok) throw new Error(String(res.status))
      const { items } = (await res.json()) as { items: ProductIndexItem[] }
      setIndex({ status: 'ready', items })
    } catch {
      setIndex((s) => ({ ...s, status: 'error' }))
    }
  }, [])

  const open = useCallback(
    (query = '') => {
      if (!live.current.isOpen) {
        const el = document.activeElement
        returnFocus.current = el instanceof HTMLElement && el !== document.body ? el : null
      }
      setInitialQuery(query)
      setOpen(true)
      void loadIndex()
    },
    [loadIndex],
  )
  const close = useCallback(() => setOpen(false), [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Chỗ khác đã xử lý phím này (ô soạn thảo, hộp thoại…): để yên.
      if (e.defaultPrevented || !live.current.signedIn) return
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (live.current.isOpen) close()
        else open()
      } else if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !live.current.isOpen &&
        !isEditable(e.target)
      ) {
        e.preventDefault()
        open()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, close])

  useEffect(() => {
    if (isOpen) return
    const el = returnFocus.current
    returnFocus.current = null
    if (el?.isConnected) el.focus({ preventScroll: true })
  }, [isOpen])

  const api = useMemo<CommandPaletteApi>(
    () => ({ isOpen, initialQuery, openPalette: open, closePalette: close }),
    [isOpen, initialQuery, open, close],
  )

  return (
    <PaletteContext value={api}>
      {children}
      {isOpen && (
        <PaletteDialog
          initialQuery={initialQuery}
          index={index}
          retryIndex={() => void loadIndex()}
          onClose={close}
        />
      )}
    </PaletteContext>
  )
}

// ——— Tìm ———

const MAX_PRODUCTS = 6
const MAX_COMMANDS = 5
const MAX_QUERY = 60
const DEBOUNCE_MS = 150
const LOW_STOCK = 3 // ngưỡng sắp hết mặc định (chủ chốt 3 chiếc); danh mục gõ tìm không mang ngưỡng riêng từng mã

type Doc<T> = { item: T; k0: string; k1: string }
type Hit<T> = { item: T; score: number }

function makeFuse<T>(items: T[], fields: (t: T) => [string, string]): Fuse<Doc<T>> {
  const docs = items.map((item) => {
    const [a, b] = fields(item)
    return { item, k0: stripVietnamese(a), k1: stripVietnamese(b) }
  })
  return new Fuse(docs, {
    threshold: 0.3,
    ignoreLocation: true,
    includeScore: true,
    keys: [
      { name: 'k0', weight: 2 },
      { name: 'k1', weight: 1 },
    ],
  })
}

/** Mỗi từ gõ (đã bỏ dấu) phải khớp gần đúng ở một trong hai trường, như ô Combobox. */
function find<T>(fuse: Fuse<Doc<T>>, q: string, limit: number): Hit<T>[] {
  const tokens = stripVietnamese(q).split(' ').filter(Boolean)
  if (!tokens.length) return []
  const query = { $and: tokens.map((t) => ({ $or: ['k0', 'k1'].map((k) => ({ [k]: t })) })) }
  return fuse.search(query, { limit }).map((r) => ({ item: r.item.item, score: r.score ?? 1 }))
}

let commandFuse: Fuse<Doc<Command>> | null = null
const commandIndex = () => (commandFuse ??= makeFuse(commands, (c) => [c.label, c.keywords]))

type Remote =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ok'; data: StaffSearch }

type Fetched = { term: string; status: 'ok' | 'error'; data?: StaffSearch }

/** Phiếu, đơn hàng, nhà cung cấp: hỏi `/api/staff/search` sau 150ms ngưng gõ, bỏ câu hỏi cũ khi gõ tiếp. */
function useRemoteSearch(q: string): Remote {
  const term = q.trim().slice(0, MAX_QUERY)
  const [fetched, setFetched] = useState<Fetched | null>(null)

  useEffect(() => {
    if (term.length < 2) return
    const ctrl = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/staff/search?q=${encodeURIComponent(term)}`, {
          credentials: 'same-origin',
          cache: 'no-store',
          signal: ctrl.signal,
        })
        if (!res.ok) throw new Error(String(res.status))
        setFetched({ term, status: 'ok', data: (await res.json()) as StaffSearch })
      } catch {
        if (!ctrl.signal.aborted) setFetched({ term, status: 'error' })
      }
    }, DEBOUNCE_MS)
    return () => {
      window.clearTimeout(timer)
      ctrl.abort()
    }
  }, [term])

  if (term.length < 2) return { status: 'idle' }
  if (!fetched || fetched.term !== term) return { status: 'loading' }
  return fetched.status === 'ok' && fetched.data
    ? { status: 'ok', data: fetched.data }
    : { status: 'error' }
}

// ——— Hiển thị ———

type Option = { key: string; href: string; label: string; node: ReactNode }
type Group = { key: string; title: string; options: Option[] }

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

function stockBadge(n: number): { tone: Tone; text: string } {
  if (n < 0) return { tone: 'danger', text: `Tồn ${qty(n)}` }
  if (n === 0) return { tone: 'danger', text: 'Hết hàng' }
  return { tone: n <= LOW_STOCK ? 'warn' : 'ok', text: `Tồn ${qty(n)}` }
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

const commandOption = (c: Command): Option => ({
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

const productOption = (p: ProductIndexItem): Option => {
  const b = stockBadge(p.stockQty)
  return {
    key: `p${p.id}`,
    href: `/admin/kho/ton-kho?q=${encodeURIComponent(p.sku)}`,
    label: `${p.sku} ${p.name}, ${b.text}`,
    node: (
      <Row
        icon={Tag}
        title={<span className={styles.mono}>{p.sku}</span>}
        sub={p.name}
        meta={<StatusBadge tone={b.tone}>{b.text}</StatusBadge>}
      />
    ),
  }
}

function remoteGroups(data: StaffSearch): Group[] {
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

function PaletteDialog({
  initialQuery,
  index,
  retryIndex,
  onClose,
}: {
  initialQuery: string
  index: IndexState
  retryIndex: () => void
  onClose: () => void
}) {
  const router = useRouter()
  const id = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [q, setQ] = useState(initialQuery)
  const [act, setAct] = useState(0)
  const remote = useRemoteSearch(q)

  // Mở tức thì, không hoạt ảnh (mục 4.5): showModal() cho bẫy tiêu điểm và nền mờ của trình duyệt.
  useLayoutEffect(() => {
    const d = dialogRef.current
    if (d && !d.open) {
      if (typeof d.showModal === 'function') d.showModal()
      else d.setAttribute('open', '')
    }
    inputRef.current?.focus()
  }, [])

  const productFuse = useMemo(
    () => (index.status === 'ready' ? makeFuse(index.items, (p) => [p.sku, p.name]) : null),
    [index],
  )

  const term = q.trim()
  const groups = useMemo<Group[]>(() => {
    if (!term) {
      return [
        {
          key: 'do',
          title: 'Làm nhanh',
          options: commands.filter((c) => c.id.startsWith('do:')).map(commandOption),
        },
        {
          key: 'go',
          title: 'Đi tới',
          options: commands.filter((c) => c.id.startsWith('go:')).map(commandOption),
        },
      ]
    }
    const cmd = find(commandIndex(), term, MAX_COMMANDS)
    const prod = productFuse ? find(productFuse, term, MAX_PRODUCTS) : []
    // Nhóm khớp sát hơn lên trước: gõ SKU thì sản phẩm trước, gõ tên việc thì lệnh trước.
    const local = [
      {
        key: 'products',
        title: 'Sản phẩm',
        best: prod[0]?.score ?? 2,
        options: prod.map((h) => productOption(h.item)),
      },
      {
        key: 'commands',
        title: 'Lệnh',
        best: cmd[0]?.score ?? 2,
        options: cmd.map((h) => commandOption(h.item)),
      },
    ]
      .filter((g) => g.options.length > 0)
      .sort((a, b) => a.best - b.best)
    return [...local, ...(remote.status === 'ok' ? remoteGroups(remote.data) : [])]
  }, [term, productFuse, remote])

  const flat = groups.flatMap((g) => g.options)
  const active = Math.min(act, Math.max(0, flat.length - 1))
  const optId = (i: number) => `${id}-o${i}`

  useEffect(() => {
    document.getElementById(optId(active))?.scrollIntoView({ block: 'nearest' })
  })

  const pick = (o: Option | undefined) => {
    if (!o) return
    onClose()
    // Tải file (/api/…): trình duyệt tải về, trang đứng yên. Còn lại: chuyển trang trong quản trị.
    if (o.href.startsWith('/api/')) window.location.assign(o.href)
    else router.push(o.href)
  }

  // Số thứ tự đầu của từng nhóm trong danh sách phẳng (id của mục và phím ↑ ↓ dùng thứ tự này).
  const starts = groups.reduce<number[]>(
    (acc, g, i) => [...acc, i === 0 ? 0 : acc[i - 1] + groups[i - 1].options.length],
    [],
  )
  const status: ReactNode[] = []
  if (term && index.status === 'loading')
    status.push(
      <p key="il" className={styles.status}>
        Đang tải danh mục sản phẩm…
      </p>,
    )
  if (index.status === 'error')
    status.push(
      <div key="ie" className={styles.status} data-tone="error">
        <WarningCircle size={18} aria-hidden="true" />
        <span>Không tải được danh mục sản phẩm. Lệnh, phiếu, đơn hàng vẫn tìm được.</span>
        <button type="button" className={styles.retry} onClick={retryIndex}>
          Thử lại
        </button>
      </div>,
    )
  if (remote.status === 'loading')
    status.push(
      <p key="rl" className={`${styles.status} ${styles.late}`}>
        <span className={styles.spin} aria-hidden="true" />
        Đang tìm phiếu, đơn hàng, nhà cung cấp…
      </p>,
    )
  if (remote.status === 'error')
    status.push(
      <p key="re" className={styles.status} data-tone="error">
        <WarningCircle size={18} aria-hidden="true" />
        Không tìm được phiếu, đơn hàng, nhà cung cấp. Gõ tiếp để thử lại.
      </p>,
    )
  if (term.length === 1)
    status.push(
      <p key="one" className={styles.status}>
        Gõ thêm 1 ký tự để tìm cả phiếu, đơn hàng, nhà cung cấp.
      </p>,
    )
  // "Không có gì khớp" chỉ khi đã tìm xong mọi nguồn; nguồn nào lỗi thì đã có dòng báo lỗi ở trên.
  else if (term && !flat.length && remote.status === 'ok' && index.status === 'ready')
    status.push(
      <div key="none" className={styles.empty}>
        <b>Không có gì khớp “{term}”.</b>
        Thử SKU, số phiếu (NM-2612-0007), mã đơn hoặc số điện thoại khách.
      </div>,
    )

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-label="Bảng lệnh"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        // Bấm ra nền mờ (chính phần tử dialog, ngoài khung nội dung): đóng.
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className={styles.head}>
        <MagnifyingGlass size={20} className={styles.headIcon} aria-hidden="true" />
        <input
          ref={inputRef}
          className={styles.input}
          type="text"
          role="combobox"
          aria-label="Tìm mã hàng, số phiếu, mã đơn, số điện thoại hoặc lệnh"
          aria-expanded="true"
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={flat.length ? optId(active) : undefined}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="go"
          placeholder="Tìm mã hàng, số phiếu, mã đơn…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setAct(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              if (!flat.length) return
              const step = e.key === 'ArrowDown' ? 1 : -1
              setAct((active + step + flat.length) % flat.length)
            } else if (e.key === 'Enter') {
              e.preventDefault()
              pick(flat[active])
            }
          }}
        />
        <button type="button" className={styles.close} onClick={onClose} aria-label="Đóng">
          <kbd className={styles.closeKey} aria-hidden="true">
            Esc
          </kbd>
          <X size={20} className={styles.closeX} aria-hidden="true" />
        </button>
      </div>
      <div className={styles.body}>
        <div id={`${id}-list`} role="listbox" aria-label="Kết quả">
          {groups.map((g, gi) => (
            <div
              key={g.key}
              role="group"
              aria-labelledby={`${id}-${g.key}`}
              className={styles.group}
            >
              {/* Tên nhóm đọc qua aria-labelledby của nhóm; bản thân dòng chữ không phải một mục của listbox. */}
              <div id={`${id}-${g.key}`} className={styles.groupTitle} aria-hidden="true">
                {g.title}
              </div>
              {g.options.map((o, oi) => {
                const i = starts[gi] + oi
                return (
                  <div
                    key={o.key}
                    id={optId(i)}
                    role="option"
                    aria-selected={i === active}
                    aria-label={o.label}
                    className={styles.option}
                    onClick={() => pick(o)}
                    onMouseMove={() => i !== active && setAct(i)}
                  >
                    {o.node}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
        <div aria-live="polite">{status}</div>
      </div>
      <div className={styles.foot}>
        <span className={styles.keys}>
          <kbd>↑</kbd>
          <kbd>↓</kbd> chọn
        </span>
        <span className={styles.keys}>
          <kbd>Enter</kbd> mở
        </span>
        <span className={styles.keys}>
          <kbd>Esc</kbd> đóng
        </span>
        <span className={styles.count}>
          {index.status === 'ready'
            ? `Tìm sản phẩm trong ${qty(index.items.length)} mã`
            : index.status === 'error'
              ? 'Chưa có danh mục sản phẩm'
              : 'Đang tải danh mục sản phẩm…'}
        </span>
      </div>
    </dialog>
  )
}
