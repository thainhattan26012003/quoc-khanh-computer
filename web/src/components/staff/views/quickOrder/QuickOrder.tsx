'use client'

import { X } from '@phosphor-icons/react/dist/ssr'
import { useMemo, useRef, useState } from 'react'

import { Button, Notice, StatusBadge, type Tone } from '@/components/staff/ui'
import { createSearch } from '@/lib/domain/search'
import { formatVnd } from '@/lib/domain/money'
import { normalizePhoneVN } from '@/lib/domain/phone'
import { computeTotals } from '@/lib/domain/totals'
import type { SearchItem } from '@/lib/domain/types'

import { createQuickOrder } from './actions'
import s from './QuickOrder.module.css'

export type StockInfo = { stockQty: number; allowPreorder: boolean }
/** `price` is typed by staff when the product is contact-for-price (item.price == null). */
type Line = { item: SearchItem; qty: number; price: string }
const MAX_PRICE = 1_000_000_000
const parsePrice = (v: string): number | null => (/^\d+$/.test(v) && Number(v) <= MAX_PRICE ? Number(v) : null)
const unitOf = (l: Line): number | null => (l.item.price == null ? parsePrice(l.price) : l.item.price)

function stockLabel(st: StockInfo | undefined): { text: string; tone: Tone } {
  if (!st) return { text: 'Không rõ tồn', tone: 'neutral' }
  if (st.stockQty > 0) return { text: `Còn ${st.stockQty}`, tone: 'ok' }
  return st.allowPreorder ? { text: 'Đặt trước', tone: 'warn' } : { text: 'Hết hàng', tone: 'neutral' }
}

const clampQty = (n: number) => Math.min(99, Math.max(1, Math.round(n) || 1))

export function QuickOrder({ items, stock }: { items: SearchItem[]; stock: Record<string, StockInfo> }) {
  const search = useMemo(() => createSearch(items), [items])
  const [query, setQuery] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [source, setSource] = useState<'zalo' | 'store'>('zalo')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Lần bấm "Lưu và chốt" vừa rồi bị chặn vì thiếu đơn giá: tô đỏ các ô đơn giá còn sai. */
  const [priceError, setPriceError] = useState(false)
  const [done, setDone] = useState<{ code: string; total: number } | null>(null)
  const key = useRef<string>('')

  const hits = query.trim() ? search(query, 8) : []
  const { total } = computeTotals(lines.map((l) => ({ unitPrice: unitOf(l) ?? 0, qty: l.qty })))

  function add(item: SearchItem) {
    setLines((ls) => (ls.some((l) => l.item.id === item.id) ? ls.map((l) => (l.item.id === item.id ? { ...l, qty: clampQty(l.qty + 1) } : l)) : [...ls, { item, qty: 1, price: '' }]))
    setQuery('')
  }
  const setQty = (id: string, qty: number) => setLines((ls) => ls.map((l) => (l.item.id === id ? { ...l, qty: clampQty(qty) } : l)))

  const setPrice = (id: string, price: string) => setLines((ls) => ls.map((l) => (l.item.id === id ? { ...l, price: price.replace(/\D/g, '') } : l)))

  async function submit() {
    if (pending) return
    setError(null)
    setPriceError(false)
    if (lines.length === 0) return setError('Chưa chọn sản phẩm nào')
    if (lines.some((l) => unitOf(l) === null)) {
      setPriceError(true)
      return setError('Nhập đơn giá hợp lệ (số nguyên từ 0 đến 1.000.000.000) cho hàng liên hệ báo giá')
    }
    if (phone.trim() && !normalizePhoneVN(phone)) return setError('Số điện thoại không hợp lệ')
    setPending(true)
    try {
      const res = await createQuickOrder({
        idempotencyKey: (key.current ||= crypto.randomUUID()),
        source,
        customerName: name,
        phone,
        lines: lines.map((l) => ({ productId: l.item.id, qty: l.qty, ...(l.item.price == null ? { unitPrice: unitOf(l) ?? 0 } : {}) })),
      })
      if (res.ok) setDone({ code: res.code, total: res.total })
      else setError(res.error)
    } catch {
      setError('Mất kết nối, bấm lại để thử lại (đơn không bị tạo trùng)')
    } finally {
      setPending(false)
    }
  }

  function reset() {
    key.current = crypto.randomUUID()
    setLines([])
    setName('')
    setPhone('')
    setQuery('')
    setError(null)
    setPriceError(false)
    setDone(null)
  }

  if (done) {
    return (
      <section className={s.done} aria-live="polite">
        <span className={s.tick} aria-hidden="true">
          {/* H12: dấu tích vẽ nét một lần (stroke-dashoffset). */}
          <svg className={s.checkDraw} viewBox="0 0 24 24">
            <path d="m5 12.5 4.5 4.5L19 7" />
          </svg>
        </span>
        <h2 className={s.doneTitle}>Đã chốt đơn</h2>
        <p className={s.code} data-testid="order-code">
          {done.code}
        </p>
        <p className={s.muted}>Tổng {formatVnd(done.total)} · kho đã được trừ</p>
        <Button variant="primary" size="lg" className={s.wide} onClick={reset}>
          Tạo đơn khác
        </Button>
      </section>
    )
  }

  return (
    <form
      className={s.wrap}
      // Kiểm tra bằng code (chữ tiếng Việt, ô đơn giá sai có aria-invalid) thay cho bong bóng "required" của trình duyệt.
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <input
        type="search"
        className={s.search}
        aria-label="Tìm sản phẩm"
        placeholder="Tìm sản phẩm (tên, hãng...)"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        autoComplete="off"
        enterKeyHint="search"
      />
      {query.trim() && (
        <ul className={s.hits}>
          {hits.length === 0 && <li className={s.muted}>Không thấy sản phẩm</li>}
          {hits.map((h) => {
            const st = stockLabel(stock[h.id])
            return (
              <li key={h.id}>
                <button type="button" className={s.hit} onClick={() => add(h)}>
                  <span className={s.hitName}>{h.name}</span>
                  <span className={s.hitMeta}>
                    <b>{h.price == null ? 'Liên hệ' : formatVnd(h.price)}</b>
                    <StatusBadge tone={st.tone}>{st.text}</StatusBadge>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <ul className={s.lines} aria-label="Sản phẩm trong đơn">
        {lines.map((l) => (
          <li key={l.item.id} className={s.line}>
            <div className={s.lineName}>
              {l.item.name}
              {l.item.price != null && <span className={s.muted}> · {formatVnd(l.item.price)}</span>}
              {l.item.price == null && (
                <label className={s.priceIn}>
                  Đơn giá (₫)
                  <input
                    aria-label={`Đơn giá ${l.item.name}`}
                    inputMode="numeric"
                    required
                    aria-invalid={priceError && unitOf(l) === null ? true : undefined}
                    value={l.price}
                    onChange={(e) => setPrice(l.item.id, e.target.value)}
                  />
                </label>
              )}
            </div>
            <div className={s.qty}>
              <button type="button" aria-label="Giảm số lượng" onClick={() => setQty(l.item.id, l.qty - 1)} disabled={l.qty <= 1}>
                −
              </button>
              <input
                aria-label="Số lượng"
                inputMode="numeric"
                value={l.qty}
                onChange={(e) => setQty(l.item.id, Number(e.target.value.replace(/\D/g, '')))}
              />
              <button type="button" aria-label="Tăng số lượng" onClick={() => setQty(l.item.id, l.qty + 1)} disabled={l.qty >= 99}>
                +
              </button>
              <button type="button" className={s.remove} aria-label={`Xóa ${l.item.name}`} onClick={() => setLines((ls) => ls.filter((x) => x.item.id !== l.item.id))}>
                <X aria-hidden="true" />
              </button>
            </div>
          </li>
        ))}
      </ul>

      <fieldset className={s.source}>
        <legend>Nguồn đơn</legend>
        <label>
          <input type="radio" name="source" checked={source === 'zalo'} onChange={() => setSource('zalo')} /> Zalo
        </label>
        <label>
          <input type="radio" name="source" checked={source === 'store'} onChange={() => setSource('store')} /> Tại quầy
        </label>
      </fieldset>

      <label className={s.field}>
        Tên khách (không bắt buộc)
        <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
      </label>
      <label className={s.field}>
        Số điện thoại (không bắt buộc)
        <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="off" />
      </label>

      <div className={s.footer}>
        <p className={s.total}>
          Tổng <b>{formatVnd(total)}</b>
        </p>
        {error && <Notice tone="danger">{error}</Notice>}
        <Button type="submit" variant="primary" size="lg" className={s.wide} busy={pending} disabled={lines.length === 0}>
          {pending ? 'Đang lưu...' : 'Lưu và chốt'}
        </Button>
      </div>
    </form>
  )
}
