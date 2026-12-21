'use client'

import { useRef, useState } from 'react'

import { Button } from '@/components/staff/ui/Button'
import { qty as fmtQty } from '@/components/staff/ui/fmt'
import { stripVietnamese } from '@/lib/domain/text'
import type { VoucherType } from '@/lib/inventory/voucherTypes'
import type { ProductIndexItem } from '@/lib/staff/productIndex'

import { isPriced, isTaxed, stocktakeDiff, type EditorLine } from './editorState'
import { LineRow, parseQty, type LinePatch } from './LineRow'
import styles from './VoucherEditor.module.css'

/** Trên 200 dòng thì chia trang, 100 dòng một trang (kế hoạch mục 4.7c). */
export const PAGED_FROM = 200
export const PAGE_SIZE = 100

export type KkTab = 'all' | 'match' | 'over' | 'under' | 'uncounted'
export type GridView = {
  tab: KkTab
  query: string
  page: number
  /**
   * Tab Khớp/Thừa/Thiếu: các dòng có mặt lúc chọn tab hoặc gõ ô tìm. Dòng đã hiện thì ở lại tới khi đổi tab hay ô tìm,
   * kể cả khi số đang gõ đưa nó sang nhóm khác (gõ "1" của "14" không được làm dòng biến mất giữa chừng). Số trên tab
   * vẫn đếm theo số mới.
   */
  pinned?: ReadonlySet<string>
}

const KK_TABS: { key: KkTab; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'match', label: 'Khớp' },
  { key: 'over', label: 'Thừa' },
  { key: 'under', label: 'Thiếu' },
  { key: 'uncounted', label: 'Chưa đếm' },
]

const fold = (s: string) => stripVietnamese(s).replace(/\s+/g, ' ').trim()
const matches = (p: { sku: string; name: string }, q: string) => !q || fold(`${p.sku} ${p.name}`).includes(q)

function inTab(tab: KkTab, l: EditorLine): boolean {
  if (tab === 'all') return true
  if (l.qty == null) return false
  const d = stocktakeDiff(l).diff
  return tab === 'match' ? d === 0 : tab === 'over' ? d > 0 : tab === 'under' ? d < 0 : false
}

/** Các dòng đang xem (theo tab kiểm kê và ô tìm), kèm số thứ tự trong cả phiếu. */
export function visibleLines(type: VoucherType, lines: readonly EditorLine[], view: GridView): { line: EditorLine; n: number }[] {
  const q = fold(view.query)
  const tab = type === 'stocktake' ? view.tab : 'all'
  const out: { line: EditorLine; n: number }[] = []
  lines.forEach((line, i) => {
    if ((inTab(tab, line) || (tab !== 'all' && view.pinned?.has(line.key))) && matches(line, q)) out.push({ line, n: i + 1 })
  })
  return out
}

/** Chọn tab hoặc đổi ô tìm: chốt các dòng đang thuộc tab (xem `GridView.pinned`). Tab Tất cả, Chưa đếm không cần chốt. */
export function pinView(type: VoucherType, lines: readonly EditorLine[], tab: KkTab, query: string): GridView {
  const v: GridView = { tab, query, page: 1 }
  if (type !== 'stocktake' || tab === 'all' || tab === 'uncounted') return v
  return { ...v, pinned: new Set(visibleLines(type, lines, v).map((r) => r.line.key)) }
}

/**
 * Dòng vào tab sau lúc chốt (dán từ Excel, gõ lại mã đã có thì cộng 1) rồi được bấm vào ô: chốt thêm dòng đó, để gõ số
 * đưa nó sang nhóm khác cũng không làm dòng biến mất. Giữ tới khi đổi tab hoặc ô tìm.
 */
export function pinRow(view: GridView, key: string): GridView {
  if (!view.pinned || view.pinned.has(key)) return view
  return { ...view, pinned: new Set([...view.pinned, key]) }
}

export const paged = (total: number, lineCount: number) => lineCount > PAGED_FROM && total > PAGE_SIZE

/** Phân trang trong khung (không đổi URL: phiếu đang soạn không được mất). */
export function Pager({ page, pages, total, unit, onPage }: { page: number; pages: number; total: number; unit: string; onPage: (p: number) => void }) {
  return (
    <div className={styles.pager}>
      <span className={styles.num}>
        Trang {page} / {pages} · {fmtQty(total)} {unit}
      </span>
      <div>
        <Button disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Trang trước
        </Button>
        <Button disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Trang sau
        </Button>
      </div>
    </div>
  )
}

/**
 * Mã chưa đếm (tab "Chưa đếm" của phiếu kiểm kê): gõ số đếm rồi Enter (hoặc rời ô) thì mã thành một dòng phiếu.
 * Chỉ Enter mới đưa tiêu điểm sang mã kế tiếp; rời ô bằng chuột thì tiêu điểm ở nguyên chỗ người dùng bấm.
 */
function UncountedRow({ p, onCount }: { p: ProductIndexItem; onCount: (p: ProductIndexItem, qty: number) => void }) {
  const [text, setText] = useState('')
  // Đã ghi bằng Enter: dòng sắp biến mất, blur theo sau (nếu có) không được ghi lần nữa.
  const done = useRef(false)
  const commit = () => {
    const q = parseQty(text)
    if (q == null || done.current) return false
    done.current = true
    onCount(p, q)
    return true
  }
  return (
    <tr className={`${styles.uncounted} ${styles.kk}`}>
      <td className={styles.idx} />
      <td className={`${styles.cSku} ${styles.mono}`}>{p.sku}</td>
      <td className={styles.name}>
        <div>{p.name}</div>
        <div className={styles.sub}>
          <span className={`${styles.subSku} ${styles.mono}`}>{p.sku}</span>
        </div>
      </td>
      <td className={`${styles.r} ${styles.cStock}`} data-label="Tồn sổ">
        {fmtQty(p.stockQty)}
      </td>
      <td className={`${styles.r} ${styles.cQty} ${styles.wQty}`} data-label="Thực đếm">
        <input
          className={styles.cellIn}
          inputMode="numeric"
          autoComplete="off"
          placeholder="—"
          aria-label={`Thực đếm ${p.sku}`}
          data-uncounted={p.id}
          value={text}
          onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, 9))}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            if (parseQty(text) == null) return
            // Sang ô mã kế tiếp trước khi dòng này rời khỏi lưới, để đếm liền tay.
            const all = Array.from(document.querySelectorAll<HTMLInputElement>('input[data-uncounted]'))
            const next = all[all.indexOf(e.currentTarget) + 1]
            commit()
            next?.focus()
          }}
          onBlur={() => {
            commit()
          }}
        />
      </td>
      <td className={styles.cDiff} />
      <td className={styles.cVal} />
      <td className={styles.cDel} />
    </tr>
  )
}

type Props = {
  type: VoucherType
  lines: EditorLine[]
  view: GridView
  setView: (v: GridView) => void
  title: string
  lastCostOf: Map<number, number | null>
  soldOf: Map<number, number> | null
  uncountedList: ProductIndexItem[]
  /** Danh mục sản phẩm (nguồn của tab Chưa đếm) đã tải chưa. */
  indexState: 'loading' | 'ready' | 'failed'
  flash: { key: string; n: number } | null
  onFlashed: (key: string) => void
  onChange: (key: string, patch: LinePatch) => void
  onRemove: (key: string) => void
  onEnterQty: (key: string) => void
  onEnterCost: (key: string) => void
  onCount: (p: ProductIndexItem, qty: number) => void
  /** Ô thêm sản phẩm, đặt giữa tiêu đề khối và lưới. */
  addBox: React.ReactNode
}

/** Lưới dòng của trình soạn: tab kiểm kê, ô tìm trong phiếu, phân trang khi trên 200 dòng. */
export function LineGrid({ type, lines, view, setView, title, lastCostOf, soldOf, uncountedList, indexState, flash, onFlashed, onChange, onRemove, onEnterQty, onEnterCost, onCount, addBox }: Props) {
  const kk = type === 'stocktake'
  const showSearch = kk || lines.length > PAGED_FROM
  const uncountedTab = kk && view.tab === 'uncounted'
  const q = fold(view.query)

  const rows = uncountedTab ? [] : visibleLines(type, lines, view)
  const extra = uncountedTab ? uncountedList.filter((p) => matches(p, q)) : []
  const total = uncountedTab ? extra.length : rows.length
  const isPaged = uncountedTab ? total > PAGE_SIZE : paged(total, lines.length)
  const pages = isPaged ? Math.max(1, Math.ceil(total / PAGE_SIZE)) : 1
  const page = Math.min(Math.max(1, view.page), pages)
  const from = isPaged ? (page - 1) * PAGE_SIZE : 0
  const to = isPaged ? from + PAGE_SIZE : total

  const counts: Record<KkTab, number> = { all: lines.length, match: 0, over: 0, under: 0, uncounted: uncountedList.length }
  if (kk) for (const l of lines) for (const t of ['match', 'over', 'under'] as const) if (inTab(t, l)) counts[t]++

  const cols = 4 + 1 + (isPriced(type) ? 2 : 0) + (isTaxed(type) ? 1 : 0) + (kk ? 2 : 0) + 1
  const tabsId = 'kk-tabpanel'

  return (
    <section className={styles.panel} aria-labelledby="lines-h">
      <div className={styles.panelHead}>
        <h2 id="lines-h">
          {title} <span className={styles.count}>· {fmtQty(lines.length)} dòng</span>
        </h2>
      </div>
      {addBox}
      {showSearch && (
        <div className={styles.inSearch}>
          <input
            type="search"
            className={styles.input}
            aria-label="Tìm trong phiếu"
            placeholder="Tìm SKU hoặc tên trong phiếu"
            value={view.query}
            onChange={(e) => setView(pinView(type, lines, view.tab, e.target.value))}
          />
          {q && (
            <span role="status">
              {fmtQty(total)} {uncountedTab ? 'mã' : 'dòng'} khớp
            </span>
          )}
        </div>
      )}
      {kk && (
        <div className={styles.ptabs} role="tablist" aria-label="Lọc dòng kiểm kê">
          {KK_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={view.tab === t.key}
              aria-controls={tabsId}
              onClick={() => setView(pinView(type, lines, t.key, view.query))}
            >
              {t.label}
              <span className={styles.badge}>{fmtQty(counts[t.key])}</span>
            </button>
          ))}
        </div>
      )}
      <div className={styles.wrap} id={kk ? tabsId : undefined} role={kk ? 'tabpanel' : undefined} aria-label={kk ? 'Dòng kiểm kê' : undefined}>
        <table className={styles.lines}>
          <caption className={styles.sr}>Các dòng hàng của phiếu</caption>
          <thead>
            <tr>
              <th className={styles.idx} scope="col">
                #
              </th>
              <th scope="col">SKU</th>
              <th scope="col">Tên hàng</th>
              <th className={styles.r} scope="col">
                {kk ? 'Tồn sổ' : 'Tồn'}
              </th>
              <th className={`${styles.r} ${styles.wQty}`} scope="col">
                {kk ? 'Thực đếm' : 'Số lượng'}
              </th>
              {isPriced(type) && (
                <th className={`${styles.r} ${styles.wCost}`} scope="col">
                  {type === 'opening' ? 'Đơn giá vốn' : 'Đơn giá chưa VAT'}
                </th>
              )}
              {isTaxed(type) && (
                <th className={`${styles.r} ${styles.wVat}`} scope="col">
                  VAT
                </th>
              )}
              {isPriced(type) && (
                <th className={`${styles.r} ${styles.wTot}`} scope="col">
                  Thành tiền
                </th>
              )}
              {kk && (
                <>
                  <th className={`${styles.r} ${styles.wDiff}`} scope="col">
                    Chênh lệch
                  </th>
                  <th className={`${styles.r} ${styles.wTot}`} scope="col">
                    Giá trị chênh
                  </th>
                </>
              )}
              <th scope="col">
                <span className={styles.sr}>Xóa</span>
              </th>
            </tr>
          </thead>
          <tbody
            onFocus={(e) => {
              const key = (e.target as HTMLElement).closest('tr[data-line]')?.getAttribute('data-line')
              if (key) {
                const next = pinRow(view, key)
                if (next !== view) setView(next)
              }
            }}
          >
            {uncountedTab && (
              <tr className={styles.noteRow}>
                <td colSpan={cols}>Mã có tồn nhưng chưa nằm trên phiếu. Gõ số đếm rồi Enter là mã đó thành một dòng phiếu; để trống thì tồn giữ nguyên khi ghi sổ.</td>
              </tr>
            )}
            {uncountedTab && extra.slice(from, to).map((p) => <UncountedRow key={p.id} p={p} onCount={onCount} />)}
            {uncountedTab && total === 0 && (
              <tr className={styles.emptyRow}>
                <td colSpan={cols}>
                  {indexState === 'failed'
                    ? 'Không tải được danh mục sản phẩm. Tải lại trang để xem mã chưa đếm.'
                    : indexState === 'loading'
                      ? 'Đang tải danh mục sản phẩm…'
                      : q
                        ? 'Không có mã chưa đếm nào khớp.'
                        : 'Mọi mã có tồn đã nằm trên phiếu.'}
                </td>
              </tr>
            )}
            {!uncountedTab &&
              rows.slice(from, to).map(({ line, n }) => (
                <LineRow
                  key={line.key}
                  type={type}
                  line={line}
                  n={n}
                  lastCost={lastCostOf.get(line.productId)}
                  sold={soldOf?.get(line.productId)}
                  flash={flash?.key === line.key ? flash.n : undefined}
                  onFlashed={onFlashed}
                  onChange={onChange}
                  onRemove={onRemove}
                  onEnterQty={onEnterQty}
                  onEnterCost={onEnterCost}
                />
              ))}
            {!uncountedTab && rows.length === 0 && (
              <tr className={styles.emptyRow}>
                <td colSpan={cols}>
                  {lines.length === 0 ? 'Phiếu chưa có dòng nào. Gõ SKU hoặc tên vào ô phía trên, hoặc dán từ Excel.' : 'Không có dòng nào khớp.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {isPaged && <Pager page={page} pages={pages} total={total} unit={uncountedTab ? 'mã' : 'dòng'} onPage={(p) => setView({ ...view, page: p })} />}
    </section>
  )
}
