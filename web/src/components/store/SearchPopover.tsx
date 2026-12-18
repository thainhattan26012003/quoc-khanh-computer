'use client'

import { Clock, ImageSquare, MagnifyingGlass, SquaresFour, X } from '@phosphor-icons/react/dist/ssr'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react'

import { formatVnd } from '@/lib/domain/money'
import { addRecent, parseRecent, RECENT_KEY } from '@/lib/domain/recentSearches'
import { createSearch } from '@/lib/domain/search'
import { matchCategories, type CategoryHit } from '@/lib/domain/searchCategories'
import type { SearchItem } from '@/lib/domain/types'

import { OPEN_SEARCH_EVENT, type OpenSearchDetail } from './searchEvent'
import styles from './SearchPopover.module.css'

const INDEX_URL = '/search-index.json'

let indexPromise: Promise<SearchItem[]> | null = null
/** Fetched once per page load and kept in memory; a failure is not cached so the next open retries. */
function loadIndex(): Promise<SearchItem[]> {
  indexPromise ??= fetch(INDEX_URL)
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status))
      return r.json() as Promise<SearchItem[]>
    })
    .catch((e) => {
      indexPromise = null
      throw e
    })
  return indexPromise
}

type Option = { id: string; kind: 'product' | 'category' | 'recent'; label: string; href?: string; item?: SearchItem }

function isTyping(el: Element | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable
}

/** Bottom edge of the header row: the desktop panel hangs from it. */
function headerBottom(): number {
  return Math.max(0, document.querySelector('[data-header-row]')?.getBoundingClientRect().bottom ?? 0)
}

function readRecent(): string[] {
  try {
    return parseRecent(window.localStorage.getItem(RECENT_KEY))
  } catch {
    return []
  }
}

export function SearchPopover({ categories }: { categories: CategoryHit[] }) {
  const router = useRouter()
  const uid = useId()
  const listId = `${uid}-list`
  const [open, setOpen] = useState(false)
  // Desktop: the panel hangs just under the header row, wherever the page has scrolled the top strip to.
  const [top, setTop] = useState(0)
  const [animate, setAnimate] = useState(false)
  const [q, setQ] = useState('')
  const [active, setActive] = useState(-1)
  const [items, setItems] = useState<SearchItem[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [recent, setRecent] = useState<string[]>([])
  const origin = useRef<HTMLElement | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  const close = useCallback(() => {
    setOpen(false)
    const o = origin.current
    const target = o && o.isConnected && o.offsetParent !== null ? o : [...document.querySelectorAll<HTMLElement>('[data-search-trigger]')].find((e) => e.offsetParent !== null)
    target?.focus()
  }, [])

  const show = useCallback((detail?: Partial<OpenSearchDetail>) => {
    origin.current = detail?.origin ?? null
    setAnimate(Boolean(detail?.pointer))
    setQ(detail?.query ?? '')
    setActive(-1)
    setRecent(readRecent())
    setTop(headerBottom())
    setOpen(true)
  }, [])

  // The top strip scrolls away under an open panel: keep it attached to the header row.
  useEffect(() => {
    if (!open) return
    let frame = 0
    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => setTop(headerBottom()))
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [open])

  useEffect(() => {
    const onOpen = (e: Event) => show((e as CustomEvent<OpenSearchDetail>).detail)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return
      if (isTyping(document.activeElement)) return
      e.preventDefault()
      show({ origin: null, pointer: false })
    }
    window.addEventListener(OPEN_SEARCH_EVENT, onOpen)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener(OPEN_SEARCH_EVENT, onOpen)
      window.removeEventListener('keydown', onKey)
    }
  }, [show])

  // Load the index on first open only.
  useEffect(() => {
    if (!open || items) return
    let live = true
    setFailed(false)
    loadIndex().then(
      (r) => live && setItems(r),
      () => live && setFailed(true),
    )
    return () => {
      live = false
    }
  }, [open, items, failed])

  useEffect(() => {
    if (open) input.current?.focus()
  }, [open])

  // Click outside closes; focus is left where the user clicked.
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (panel.current?.contains(t)) return
      if ((t as Element).closest?.('[data-search-trigger]')) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  const search = useMemo(() => (items ? createSearch(items) : null), [items])
  const query = q.trim()

  const options = useMemo<Option[]>(() => {
    if (!query) return recent.map((r, i) => ({ id: `${uid}-o${i}`, kind: 'recent', label: r }))
    const products = (search?.(query, 6) ?? []).map<Option>((it) => ({ id: '', kind: 'product', label: it.name, href: `/san-pham/${it.slug}`, item: it }))
    const cats = matchCategories(categories, query, 3).map<Option>((c) => ({ id: '', kind: 'category', label: c.name, href: c.href }))
    return [...products, ...cats].map((o, i) => ({ ...o, id: `${uid}-o${i}` }))
  }, [query, recent, search, categories, uid])

  const remember = (term: string) => {
    const next = addRecent(readRecent(), term)
    try {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(next))
    } catch {
      // Storage blocked: recent searches simply are not kept.
    }
  }

  const go = (href: string) => {
    if (query) remember(query)
    setOpen(false)
    router.push(href)
  }

  const choose = (o: Option) => {
    if (o.kind === 'recent') {
      setQ(o.label)
      setActive(-1)
      input.current?.focus()
      return
    }
    go(o.href!)
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (options.length === 0) return
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((a) => (a === -1 ? (step === 1 ? 0 : options.length - 1) : (a + step + options.length) % options.length))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const o = options[active]
      if (o) choose(o)
      else if (query) go(`/tim-kiem?q=${encodeURIComponent(query)}`)
    }
  }

  if (!open) return null

  const loading = Boolean(query) && !items && !failed
  const noResult = Boolean(query) && Boolean(items) && options.length === 0
  const products = options.filter((o) => o.kind === 'product')
  const cats = options.filter((o) => o.kind === 'category')
  const rowProps = (o: Option) => ({
    id: o.id,
    role: 'option' as const,
    'aria-selected': options[active]?.id === o.id,
    onMouseMove: () => setActive(options.indexOf(o)),
    onClick: () => choose(o),
  })

  return (
    <div className={styles.layer} style={{ '--pop-top': `${top}px` } as CSSProperties}>
      <div
        ref={panel}
        className={`${styles.panel} ${animate ? styles.animate : ''}`}
        role="dialog"
        aria-label="Tìm kiếm sản phẩm"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            close()
          }
        }}
      >
        <div className={styles.field}>
          <MagnifyingGlass size={20} aria-hidden="true" className={styles.icon} />
          <input
            ref={input}
            className={styles.input}
            type="text"
            role="combobox"
            aria-expanded={options.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={options[active]?.id}
            aria-label="Tìm sản phẩm"
            placeholder="Tìm sản phẩm, hãng, danh mục"
            autoComplete="off"
            enterKeyHint="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setActive(-1)
            }}
            onKeyDown={onKeyDown}
          />
          <button type="button" className={styles.close} onClick={close} aria-label="Đóng tìm kiếm">
            <X size={22} aria-hidden="true" />
          </button>
        </div>
        <div className={styles.body}>
          <ul id={listId} role="listbox" aria-label="Kết quả tìm kiếm" className={styles.list}>
            {!query && recent.length > 0 ? (
              <>
                <li role="presentation" className={styles.group}>
                  Tìm gần đây
                </li>
                {options.map((o) => (
                  <li key={o.id} {...rowProps(o)} className={styles.row}>
                    <Clock size={18} aria-hidden="true" className={styles.rowIcon} />
                    <span className={styles.rowName}>{o.label}</span>
                  </li>
                ))}
              </>
            ) : null}
            {products.map((o) => (
              <li key={o.id} {...rowProps(o)} className={styles.row}>
                <span className={styles.thumb}>
                  {o.item?.image ? <Image src={o.item.image} alt="" width={40} height={40} className={styles.thumbImg} /> : <ImageSquare size={22} aria-hidden="true" />}
                </span>
                <span className={styles.rowName}>{o.label}</span>
                <span className={styles.rowPrice}>{o.item?.price == null ? 'Liên hệ' : formatVnd(o.item.price)}</span>
              </li>
            ))}
            {cats.length > 0 ? (
              <li role="presentation" className={styles.group}>
                Danh mục
              </li>
            ) : null}
            {cats.map((o) => (
              <li key={o.id} {...rowProps(o)} className={styles.row}>
                <SquaresFour size={18} aria-hidden="true" className={styles.rowIcon} />
                <span className={styles.rowName}>{o.label}</span>
              </li>
            ))}
          </ul>
          <p className={styles.status} role="status">
            {failed ? 'Chưa tải được danh sách sản phẩm. Thử mở lại ô tìm kiếm.' : loading ? 'Đang tải...' : noResult ? 'Không tìm thấy sản phẩm phù hợp. Nhấn Enter để xem trang kết quả.' : !query && recent.length === 0 ? 'Gõ tên sản phẩm, hãng hoặc danh mục. Không cần gõ dấu.' : query && options.length > 0 ? `${options.length} gợi ý` : ''}
          </p>
        </div>
      </div>
    </div>
  )
}
