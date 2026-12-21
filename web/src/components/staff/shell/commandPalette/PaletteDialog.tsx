'use client'

import { MagnifyingGlass, WarningCircle, X } from '@phosphor-icons/react/dist/ssr'
import { useAuth } from '@payloadcms/ui'
import { useRouter } from 'next/navigation'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { qty } from '@/components/staff/ui/fmt'
import { confirmLeave } from '@/lib/staff/unsavedGuard'

import { commandsFor, type Command } from '../commands'
import styles from '../CommandPalette.module.css'
import { productIndex, searchLocal, type IndexState } from './localSearch'
import { commandOption, productOption, remoteGroups, type Group, type Option } from './options'
import { useRemoteSearch } from './useRemoteSearch'

/** Chưa gõ gì: danh sách lệnh người dùng được thấy, chia "Làm nhanh" và "Đi tới". */
const emptyGroups = (list: readonly Command[]): Group[] => [
  {
    key: 'do',
    title: 'Làm nhanh',
    options: list.filter((c) => c.id.startsWith('do:')).map(commandOption),
  },
  {
    key: 'go',
    title: 'Đi tới',
    options: list.filter((c) => c.id.startsWith('go:')).map(commandOption),
  },
]

/**
 * Thân bảng lệnh: hộp thoại `<dialog>` gốc mở tức thì (không hoạt ảnh, mục 4.5), ô tìm theo mẫu ARIA combobox với
 * danh sách `listbox` chia nhóm. ↑ ↓ chọn, Enter mở, Esc hoặc bấm nền mờ thì đóng.
 */
export function PaletteDialog({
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
  const { permissions } = useAuth()
  // Như menu trái: không hiện lệnh tới màn hình người dùng không được đọc.
  const allowed = useMemo(() => commandsFor(permissions), [permissions])
  const id = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [q, setQ] = useState(initialQuery)
  const [act, setAct] = useState(0)
  // Mục đang chọn đổi do rê chuột thì không cuộn danh sách (chỉ cuộn khi đổi bằng phím hoặc khi gõ).
  const fromHover = useRef(false)
  // Bấm nền mờ chỉ đóng khi cả lúc nhấn lẫn lúc thả đều ở nền (kéo chọn chữ trong ô rồi thả ra ngoài thì không đóng).
  const downOnBackdrop = useRef(false)
  const remote = useRemoteSearch(q)

  useLayoutEffect(() => {
    const d = dialogRef.current
    if (d && !d.open) {
      if (typeof d.showModal === 'function') d.showModal()
      else d.setAttribute('open', '')
    }
    inputRef.current?.focus()
  }, [])

  const products = useMemo(
    () => (index.items.length ? productIndex(index.items) : null),
    [index.items],
  )

  const term = q.trim()
  const groups = useMemo<Group[]>(() => {
    if (!term) return emptyGroups(allowed)
    const local: Group[] = searchLocal(term, products, allowed).map((g) =>
      g.key === 'products'
        ? { key: g.key, title: 'Sản phẩm', options: g.hits.map((h) => productOption(h.item)) }
        : { key: g.key, title: 'Lệnh', options: g.hits.map((h) => commandOption(h.item)) },
    )
    return remote.status === 'ok' ? [...local, ...remoteGroups(remote.data)] : local
  }, [term, products, remote, allowed])

  const flat = useMemo(() => groups.flatMap((g) => g.options), [groups])
  const active = Math.min(act, Math.max(0, flat.length - 1))
  const optId = (i: number) => `${id}-o${i}`

  useEffect(() => {
    if (fromHover.current) {
      fromHover.current = false
      return
    }
    document.getElementById(`${id}-o${active}`)?.scrollIntoView({ block: 'nearest' })
  }, [active, groups, id])

  const pick = (o: Option | undefined) => {
    if (!o) return
    onClose()
    // Tải file (/api/…): trình duyệt tải về, trang đứng yên. Còn lại: chuyển trang trong quản trị, nhưng phiếu đang soạn
    // có thay đổi chưa lưu thì hỏi trước; ở lại thì trang và dữ liệu giữ nguyên.
    if (o.href.startsWith('/api/')) window.location.assign(o.href)
    else if (confirmLeave(o.href)) router.push(o.href)
  }

  // Số thứ tự đầu của từng nhóm trong danh sách phẳng (id của mục và phím ↑ ↓ dùng thứ tự này).
  const starts = groups.reduce<number[]>(
    (acc, g, i) => [...acc, i === 0 ? 0 : acc[i - 1] + groups[i - 1].options.length],
    [],
  )

  const indexReady = index.status === 'ready' || index.items.length > 0
  const status: ReactNode[] = []
  if (term && !indexReady && index.status !== 'error')
    status.push(
      <p key="il" className={styles.status}>
        Đang tải danh mục sản phẩm…
      </p>,
    )
  if (index.status === 'error' && !index.items.length)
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
  else if (term && !flat.length && remote.status === 'ok' && indexReady)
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
      onMouseDown={(e) => {
        downOnBackdrop.current = e.target === e.currentTarget
      }}
      onMouseUp={(e) => {
        // Nền mờ là chính phần tử dialog, ngoài khung nội dung.
        if (downOnBackdrop.current && e.target === e.currentTarget) onClose()
        downOnBackdrop.current = false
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
                    onMouseMove={() => {
                      if (i === active) return
                      fromHover.current = true
                      setAct(i)
                    }}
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
          {indexReady
            ? `Tìm sản phẩm trong ${qty(index.items.length)} mã`
            : index.status === 'error'
              ? 'Chưa có danh mục sản phẩm'
              : 'Đang tải danh mục sản phẩm…'}
        </span>
      </div>
    </dialog>
  )
}
