'use client'

import { X } from '@phosphor-icons/react/dist/ssr'
import { memo, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'

import { money, qty as fmtQty, signedMoney, signedQty } from '@/components/staff/ui/fmt'
import { VAT_RATES } from '@/lib/inventory/vat'
import type { VoucherType } from '@/lib/inventory/voucherTypes'
import { parseVnNumber } from '@/lib/staff/pasteLines'

import { isPriced, isSet, isTaxed, lineTotal, stocktakeDiff, type EditorLine } from './editorState'
import styles from './VoucherEditor.module.css'

export type LinePatch = Partial<Pick<EditorLine, 'qty' | 'unitCost' | 'vatRate'>>

/** Nhóm nghìn kiểu Việt: 620000 → `620.000`, 15.5 → `15,5`. */
export const groupVn = (n: number) => {
  const [i, d] = String(n).split('.')
  return `${i.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}${d ? `,${d}` : ''}`
}

/** Số lượng: chỉ chữ số, tối đa 9 chữ số; trống là null. */
export const parseQty = (raw: string): number | null => {
  const digits = raw.replace(/\D/g, '').slice(0, 9)
  return digits === '' ? null : Number(digits)
}

const selectAll = (e: { currentTarget: HTMLInputElement }) => e.currentTarget.select()

/** Ô đơn giá: đang gõ thì hiện số thô (`620000`), rời ô thì nhóm nghìn (`620.000`). Nhận số kiểu Việt khi dán. */
function CostInput({ value, label, onChange, onEnter }: { value: number | null; label: string; onChange: (v: number | null) => void; onEnter: () => void }) {
  const [text, setText] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const justFocused = useRef(false)
  // Vào ô thì chọn hết ngay sau khi số thô hiện ra (trước phím gõ đầu tiên), để gõ là thay cả số.
  useLayoutEffect(() => {
    if (!justFocused.current) return
    justFocused.current = false
    input.current?.select()
  }, [text])
  return (
    <input
      ref={input}
      className={styles.cellIn}
      inputMode="decimal"
      autoComplete="off"
      aria-label={label}
      data-cell="cost"
      value={text ?? (value == null ? '' : groupVn(value))}
      onFocus={(e) => {
        justFocused.current = true
        setText(value == null ? '' : String(value).replace('.', ','))
        e.currentTarget.select()
      }}
      onBlur={() => setText(null)}
      onChange={(e) => {
        const raw = e.target.value.replace(/[^\d.,]/g, '').slice(0, 15)
        setText(raw)
        const n = raw === '' ? null : parseVnNumber(raw)
        onChange(n == null || Number.isNaN(n) ? null : n)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          onEnter()
        }
      }}
    />
  )
}

type Props = {
  type: VoucherType
  line: EditorLine
  /** Số thứ tự trong cả phiếu (không phải trong trang đang xem). */
  n: number
  lastCost: number | null | undefined
  /** Phiếu khách trả: số đã bán trên đơn gốc. */
  sold: number | undefined
  /** Đổi số thì dòng loé nền một lần (H3). */
  flash: number | undefined
  /** Loé xong: cha xóa cờ để dòng dựng lại (đổi tab, tìm, sang trang) không loé lần nữa. */
  onFlashed: (key: string) => void
  onChange: (key: string, patch: LinePatch) => void
  onRemove: (key: string) => void
  onEnterQty: (key: string) => void
  onEnterCost: (key: string) => void
}

/** Một dòng của lưới soạn phiếu. Cột theo loại phiếu (kế hoạch mục 4.7c). */
export const LineRow = memo(function LineRow({ type, line: l, n, lastCost, sold, flash, onFlashed, onChange, onRemove, onEnterQty, onEnterCost }: Props) {
  const tr = useRef<HTMLTableRowElement>(null)
  const kk = type === 'stocktake'
  const priced = isPriced(type)
  const taxed = isTaxed(type)
  const missing = l.qty == null
  const needId = `need-${l.key}`

  useEffect(() => {
    const el = tr.current
    if (!flash || !el) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onFlashed(l.key)
      return
    }
    el.dataset.flash = ''
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        delete el.dataset.flash
        onFlashed(l.key)
      })
    })
    return () => {
      cancelAnimationFrame(raf)
      delete el.dataset.flash
    }
  }, [flash, l.key, onFlashed])

  const sub =
    type === 'purchase' || type === 'purchase_return'
      ? lastCost != null
        ? `Giá nhập gần nhất ${money(lastCost)}`
        : 'Chưa nhập lần nào'
      : type === 'customer_return'
        ? sold != null
          ? `Đã bán ${fmtQty(sold)} trên đơn gốc`
          : null
        : isSet(type)
          ? `Giá vốn BQ ${money(l.avgCost)}`
          : null

  const qtyKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    onEnterQty(l.key)
  }

  const diff = kk && l.qty != null ? stocktakeDiff(l) : null
  const tone = (x: number) => (x > 0 ? styles.pos : x < 0 ? styles.neg : undefined)
  const total = lineTotal(type, l)

  return (
    <tr ref={tr} className={[styles.line, kk ? styles.kk : ''].filter(Boolean).join(' ')} data-line={l.key}>
      <td className={styles.idx}>{n}</td>
      <td className={`${styles.cSku} ${styles.mono}`}>{l.sku}</td>
      <td className={styles.name}>
        <div>{l.name}</div>
        <div className={styles.sub}>
          <span className={styles.subSku}>
            <span className={styles.mono}>{l.sku}</span>
            {sub ? ' · ' : ''}
          </span>
          {sub}
        </div>
      </td>
      <td className={`${styles.r} ${styles.cStock}`} data-label={kk ? 'Tồn sổ' : 'Tồn hiện tại'}>
        {fmtQty(l.stockQty)}
      </td>
      <td className={`${styles.r} ${styles.cQty} ${styles.wQty}`} data-label={kk ? 'Thực đếm' : 'Số lượng'}>
        <input
          className={[styles.cellIn, missing ? styles.err : ''].filter(Boolean).join(' ')}
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="next"
          aria-label={`${kk ? 'Thực đếm' : 'Số lượng'} dòng ${n}`}
          aria-invalid={missing || undefined}
          aria-describedby={missing ? needId : undefined}
          data-cell="qty"
          value={l.qty == null ? '' : String(l.qty)}
          onFocus={selectAll}
          onChange={(e) => onChange(l.key, { qty: parseQty(e.target.value) })}
          onKeyDown={qtyKey}
        />
        {missing && (
          <span className={styles.need} id={needId}>
            Nhập số lượng
          </span>
        )}
      </td>
      {priced && (
        <td className={`${styles.r} ${styles.cCost} ${styles.wCost}`} data-label={type === 'opening' ? 'Đơn giá vốn' : 'Đơn giá chưa VAT'}>
          <CostInput value={l.unitCost} label={`Đơn giá dòng ${n}`} onChange={(v) => onChange(l.key, { unitCost: v })} onEnter={() => onEnterCost(l.key)} />
        </td>
      )}
      {taxed && (
        <td className={`${styles.r} ${styles.cVat} ${styles.wVat}`} data-label="VAT">
          <select
            className={styles.cellIn}
            aria-label={`Thuế suất dòng ${n}`}
            value={l.vatRate == null ? '' : String(l.vatRate)}
            onChange={(e) => onChange(l.key, { vatRate: e.target.value === '' ? null : Number(e.target.value) })}
          >
            <option value="">Mặc định</option>
            {VAT_RATES.map((r) => (
              <option key={r} value={String(r)}>
                {r}%
              </option>
            ))}
          </select>
        </td>
      )}
      {priced && (
        <td className={`${styles.r} ${styles.cTot} ${styles.wTot}`} data-label="Thành tiền">
          {total == null ? <span className={styles.muted}>—</span> : money(total)}
        </td>
      )}
      {kk && (
        <>
          <td className={`${styles.r} ${styles.cDiff} ${styles.wDiff}`} data-label="Chênh lệch">
            {diff ? (
              <>
                <span className={tone(diff.diff)} data-testid="diff">
                  {signedQty(diff.diff)}
                </span>
                <span className={`${styles.chip} ${diff.diff > 0 ? styles.chipOk : diff.diff < 0 ? styles.chipDanger : styles.chipNeutral}`}>{diff.label}</span>
              </>
            ) : (
              <span className={styles.muted}>—</span>
            )}
          </td>
          <td className={`${styles.r} ${styles.cVal} ${styles.wTot}`} data-label="Giá trị chênh">
            {diff ? <span className={tone(diff.value)}>{diff.value === 0 ? money(0) : signedMoney(diff.value)}</span> : <span className={styles.muted}>—</span>}
          </td>
        </>
      )}
      <td className={`${styles.del} ${styles.cDel}`}>
        <button type="button" className={styles.delBtn} aria-label={`Xóa dòng ${n}, ${l.sku}`} onClick={() => onRemove(l.key)}>
          <X aria-hidden="true" />
        </button>
      </td>
    </tr>
  )
})
