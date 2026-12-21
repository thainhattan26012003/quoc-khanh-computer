'use client'

import { MagnifyingGlass } from '@phosphor-icons/react/dist/ssr'
import Fuse from 'fuse.js'
import { useId, useMemo, useState, type ReactNode } from 'react'

import { stripVietnamese } from '@/lib/domain/text'

import styles from './Combobox.module.css'

const LIMIT = 8

export type ComboboxProps<T> = {
  items: T[]
  /** Tên trường của `T` để tìm (vd. `['sku', 'name']`), trường trước nặng ký hơn. */
  keys: string[]
  toLabel: (t: T) => string
  render: (t: T) => ReactNode
  onPick: (t: T) => void
  placeholder: string
  /** Tên của ô cho trình đọc màn hình (nhãn ẩn; chữ gợi ý là `placeholder`). */
  label: string
  autoFocus?: boolean
  /**
   * Mục khớp đúng chữ đang gõ (vd. đúng SKU). Có hàm này thì: khớp đúng → mục đó đứng đầu và được chọn sẵn, Enter lấy
   * đúng nó (không lấy mục gần đúng xếp trên); không khớp đúng → chưa mục nào được chọn, Enter chỉ lấy mục đã chọn bằng
   * ↑ ↓ hoặc rê chuột.
   */
  exact?: (q: string) => T | undefined
}

/**
 * Ô gõ là tìm theo mẫu ARIA combobox (danh sách gợi ý `listbox`): bỏ dấu tiếng Việt, mỗi từ gõ khớp gần đúng ở một
 * trường bất kỳ (fuse.js). ↑ ↓ chọn, Enter lấy, Esc xóa và đóng. Danh sách hiện ngay khi gõ, không có hoạt ảnh.
 */
export function Combobox<T>({ items, keys, toLabel, render, onPick, placeholder, label, autoFocus, exact }: ComboboxProps<T>) {
  const id = useId()
  const [q, setQ] = useState('')
  const [act, setAct] = useState(-1)
  const [open, setOpen] = useState(false)

  // `keys` thường viết thẳng trong JSX (mảng mới mỗi lần vẽ): chỉ dựng lại chỉ mục khi tên trường thật sự đổi.
  const keySig = keys.join('\u0001')
  const fuse = useMemo(() => {
    const keys = keySig.split('\u0001')
    // Mỗi trường đã bỏ dấu nằm ở `k0`, `k1`… (tên phẳng: truy vấn logic của fuse.js không nhận đường dẫn mảng).
    const docs = items.map((item) => {
      const rec = item as Record<string, unknown>
      return Object.assign({ item }, ...keys.map((k, i) => ({ [`k${i}`]: stripVietnamese(String(rec[k] ?? '')) }))) as { item: T } & Record<string, string>
    })
    return new Fuse(docs, {
      threshold: 0.3,
      ignoreLocation: true,
      keys: keys.map((_, i) => ({ name: `k${i}`, weight: keys.length - i })),
    })
  }, [items, keySig])

  const hit = exact && q.trim() ? exact(q.trim()) : undefined
  const results = useMemo(() => {
    const tokens = stripVietnamese(q).split(' ').filter(Boolean)
    if (!tokens.length) return []
    const fields = keySig.split('\u0001')
    const query = { $and: tokens.map((t) => ({ $or: fields.map((_, i) => ({ [`k${i}`]: t })) })) }
    const found = fuse.search(query, { limit: LIMIT }).map((r) => r.item.item)
    return hit === undefined ? found : [hit, ...found.filter((t) => t !== hit)].slice(0, LIMIT)
  }, [fuse, keySig, q, hit])

  const expanded = open && q.trim() !== ''
  // act -1: chưa chọn bằng tay. Chế độ `exact`: chọn sẵn mục khớp đúng (đứng đầu) hoặc không chọn gì.
  const active = act < 0 ? (exact && hit === undefined ? -1 : 0) : Math.min(act, Math.max(0, results.length - 1))
  const optId = (i: number) => `${id}-opt-${i}`

  const pick = (t: T) => {
    onPick(t)
    setQ('')
    setAct(-1)
    setOpen(false)
  }

  return (
    <div className={styles.box}>
      <label htmlFor={`${id}-input`} className={styles.sr}>
        {label}
      </label>
      <MagnifyingGlass className={styles.icon} aria-hidden="true" />
      <input
        id={`${id}-input`}
        className={styles.input}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={`${id}-list`}
        aria-activedescendant={expanded && results.length && active >= 0 ? optId(active) : undefined}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="enter"
        placeholder={placeholder}
        autoFocus={autoFocus}
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setAct(-1)
          setOpen(true)
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            if (!results.length) return
            e.preventDefault()
            setOpen(true)
            const n = results.length
            setAct(active < 0 ? (e.key === 'ArrowDown' ? 0 : n - 1) : (active + (e.key === 'ArrowDown' ? 1 : -1) + n) % n)
          } else if (e.key === 'Enter') {
            if (!expanded || !results.length || active < 0) return
            e.preventDefault()
            pick(results[active])
          } else if (e.key === 'Escape') {
            if (!q) return
            e.preventDefault()
            setQ('')
            setAct(-1)
            setOpen(false)
          }
        }}
      />
      {expanded && (
        <ul id={`${id}-list`} role="listbox" aria-label={label} className={styles.list}>
          {results.length ? (
            results.map((t, i) => (
              <li
                key={i}
                id={optId(i)}
                role="option"
                aria-selected={i === active}
                aria-label={toLabel(t)}
                className={styles.option}
                onMouseDown={(e) => {
                  // Giữ tiêu điểm ở ô gõ (không blur trước khi chọn).
                  e.preventDefault()
                  pick(t)
                }}
                onMouseMove={() => i !== active && setAct(i)}
              >
                {render(t)}
              </li>
            ))
          ) : (
            <li className={styles.none} role="option" aria-selected={false} aria-disabled="true">
              Không có mục nào khớp “{q.trim()}”.
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
