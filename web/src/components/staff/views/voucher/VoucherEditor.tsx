'use client'

import { Printer, Trash } from '@phosphor-icons/react/dist/ssr'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { Button } from '@/components/staff/ui/Button'
import { dmy, qty } from '@/components/staff/ui/fmt'
import { Notice } from '@/components/staff/ui/Notice'
import { PageHeader } from '@/components/staff/ui/PageHeader'
import { VOUCHER_TYPES, type VoucherType } from '@/lib/inventory/voucherTypes'
import type { PastedLine } from '@/lib/staff/pasteLines'
import type { ProductIndexItem } from '@/lib/staff/productIndex'
import { confirmLeave, registerUnsaved, UNSAVED_MESSAGE } from '@/lib/staff/unsavedGuard'
import type { VoucherDoc } from '@/lib/staff/voucherDoc'

import { AddLineBox } from './AddLineBox'
import { DeleteDraftDialog } from './CancelDialog'
import {
  addBlank,
  addCounted,
  addPasted,
  addProduct,
  canSave,
  emptyState,
  errorText,
  fromDoc,
  isPriced,
  LINES_TITLE,
  postWarnings,
  removeLine,
  setFields,
  toPayload,
  totals,
  uncounted,
  updateLine,
  voucherTitle,
  type EditorState,
} from './editorState'
import { LineGrid, PAGE_SIZE, paged, visibleLines, type GridView } from './LineGrid'
import type { LinePatch } from './LineRow'
import { PasteDialog } from './PasteDialog'
import { PostDialog } from './PostDialog'
import { Stamp } from './Stamp'
import { barSummary, TotalsPanel } from './TotalsPanel'
import { VoucherHeaderFields, type SourceLine } from './VoucherHeaderFields'
import { NEW_TAB, VoucherReadonly } from './VoucherReadonly'
import styles from './VoucherEditor.module.css'

export type VoucherEditorProps = {
  /** null: phiếu mới (`/admin/kho/phieu/moi?type=…`). */
  doc: VoucherDoc | null
  type: VoucherType
  /** Hôm nay theo giờ Việt Nam, `YYYY-MM-DD`. */
  today: string
  /** Thuế suất mặc định (bảng thuế suất trong Cài đặt) cho dòng chưa chọn thuế suất: chỉ để xem tổng. */
  defaultVat: number
  /** Mã chọn sẵn từ Tồn kho (`?products=1,2,3`), đã kiểm dạng số. */
  prefillIds: number[]
  /** Mở ngay sau "Chép thành phiếu mới" (`?chep=1`). */
  copied: boolean
  /** Vừa ghi sổ xong (`?da-ghi-so=1`): con dấu đóng xuống một lần (H1). */
  justPosted: boolean
}

type Money = { amount: number; vatAmount: number; total: number }

/** Phần Navigation API dùng ở đây (chưa có trong lib.dom của TypeScript). */
type NavigationLike = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>
type NavigateEventLike = Event & { navigationType: 'push' | 'replace' | 'reload' | 'traverse' }

const hm = (d: Date) => d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' })

/** Đổi bộ lọc/trang của lưới sao cho dòng `key` hiện ra. */
function revealView(type: VoucherType, lines: EditorState['lines'], key: string, view: GridView): GridView {
  let v = view.tab === 'uncounted' ? { ...view, tab: 'all' as const, page: 1 } : view
  let rows = visibleLines(type, lines, v)
  let i = rows.findIndex((r) => r.line.key === key)
  if (i < 0) {
    v = { tab: 'all', query: '', page: 1 }
    rows = visibleLines(type, lines, v)
    i = rows.findIndex((r) => r.line.key === key)
  }
  if (i < 0 || !paged(rows.length, lines.length)) return v
  const page = Math.floor(i / PAGE_SIZE) + 1
  return page === v.page ? v : { ...v, page }
}

/**
 * Trình soạn phiếu nháp (kế hoạch mục 4.7c). Lưu nháp bằng REST của Payload; ghi sổ qua hộp thoại xem trước.
 * Dữ liệu đang gõ không bao giờ bị bỏ khi lưu lỗi (mất mạng, phiếu đã ghi sổ ở tab khác…).
 */
function DraftEditor({ doc, type, today, defaultVat, prefillIds, copied }: Omit<VoucherEditorProps, 'justPosted'>) {
  const router = useRouter()
  const [s, setS] = useState<EditorState>(() => (doc ? fromDoc(doc) : emptyState(type, today)))
  const [id, setId] = useState<number | null>(doc?.id ?? null)
  const [server, setServer] = useState<Money | null>(doc ? { amount: doc.amount ?? 0, vatAmount: doc.vatAmount ?? 0, total: doc.total ?? 0 } : null)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<{ text: string; reload?: boolean } | null>(null)
  const [index, setIndex] = useState<ProductIndexItem[] | null>(null)
  const [indexFailed, setIndexFailed] = useState(false)
  const [soldOf, setSoldOf] = useState<Map<number, number> | null>(null)
  const [view, setView] = useState<GridView>({ tab: 'all', query: '', page: 1 })
  const [flash, setFlash] = useState<{ key: string; n: number } | null>(null)
  const [dialog, setDialog] = useState<'post' | 'paste' | 'delete' | null>(null)
  const [postSeq, setPostSeq] = useState(0)
  const pendingFocus = useRef<{ key: string; field: 'qty' | 'cost' } | null>(null)
  const [toast, setToast] = useState<{ text: string; n: number } | null>(null)
  const addRef = useRef<HTMLDivElement>(null)
  const savingRef = useRef(false)
  const skipGuard = useRef(false)
  const t = VOUCHER_TYPES[s.type]

  const focusAdd = useCallback(() => addRef.current?.querySelector('input')?.focus(), [])
  const say = useCallback((text: string) => setToast({ text, n: Date.now() }), [])

  // Danh mục sản phẩm cho ô thêm, dán từ Excel, mã chưa đếm; rồi điền sẵn mã chọn từ Tồn kho.
  useEffect(() => {
    let live = true
    fetch('/api/staff/products-index', { credentials: 'include', cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status))
        const items = ((await res.json()) as { items: ProductIndexItem[] }).items
        if (!live) return
        setIndex(items)
        if (!doc && prefillIds.length) {
          const byId = new Map(items.map((p) => [p.id, p]))
          const picked = prefillIds.flatMap((pid) => byId.get(pid) ?? [])
          if (picked.length) setS((cur) => addBlank(cur, picked))
        }
      })
      .catch(() => live && setIndexFailed(true))
    return () => {
      live = false
    }
  }, [doc, prefillIds])

  // Mở phiếu: con trỏ ở ô thêm sản phẩm (chỉ khi có chuột, để điện thoại không bật bàn phím).
  useEffect(() => {
    if (matchMedia('(pointer: fine)').matches) focusAdd()
  }, [focusAdd])

  // Tiêu điểm vào ô của một dòng (thêm dòng, Enter sang ô kế): ngay nếu dòng đã vẽ, không thì sau lần vẽ tới.
  const tryFocus = useCallback(() => {
    const req = pendingFocus.current
    if (!req) return
    const row = document.querySelector<HTMLElement>(`tr[data-line="${CSS.escape(req.key)}"]`)
    if (!row) return
    pendingFocus.current = null
    const el = row.querySelector<HTMLInputElement>(`[data-cell="${req.field}"]`)
    if (el) {
      el.focus()
      el.select()
    } else row.scrollIntoView({ block: 'nearest' })
  }, [])
  const focusCell = useCallback(
    (key: string, field: 'qty' | 'cost') => {
      pendingFocus.current = { key, field }
      tryFocus()
    },
    [tryFocus],
  )
  useEffect(() => {
    tryFocus()
  })

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 3200)
    return () => clearTimeout(timer)
  }, [toast])

  const lastCostOf = useMemo(() => new Map((index ?? []).map((p) => [p.id, p.lastCost])), [index])
  const addItems = useMemo(() => (index && soldOf ? index.filter((p) => soldOf.has(p.id)) : (index ?? [])), [index, soldOf])
  const uncountedList = useMemo(() => (index ? uncounted(s, index) : []), [s, index])

  const reveal = (lines: EditorState['lines'], key: string) => {
    setView((v) => revealView(s.type, lines, key, v))
    pendingFocus.current = { key, field: 'qty' }
  }

  const onPick = (p: ProductIndexItem) => {
    const existed = s.lines.some((l) => l.productId === p.id)
    const { state, focusKey } = addProduct(s, p)
    setS(state)
    setFlash({ key: focusKey, n: Date.now() })
    if (existed) {
      // Mã đã có: không thêm dòng trùng, cộng 1 và cho thấy dòng đó; con trỏ ở lại ô thêm để gõ mã kế tiếp.
      setView((v) => revealView(s.type, state.lines, focusKey, v))
      requestAnimationFrame(() => document.querySelector(`tr[data-line="${CSS.escape(focusKey)}"]`)?.scrollIntoView({ block: 'nearest' }))
      say(`${p.sku} đã có trên phiếu: cộng thêm 1`)
    } else reveal(state.lines, focusKey)
  }

  const onChange = useCallback((key: string, patch: LinePatch) => setS((cur) => updateLine(cur, key, patch)), [])
  const onRemove = useCallback(
    (key: string) => {
      setS((cur) => removeLine(cur, key))
      focusAdd()
    },
    [focusAdd],
  )
  const priced = isPriced(s.type)
  const onEnterQty = useCallback((key: string) => (priced ? focusCell(key, 'cost') : focusAdd()), [priced, focusCell, focusAdd])
  const onEnterCost = useCallback(() => focusAdd(), [focusAdd])
  const onCount = useCallback((p: ProductIndexItem, n: number) => setS((cur) => (cur.lines.some((l) => l.productId === p.id) ? cur : addCounted(cur, p, n).state)), [])
  const onFlashed = useCallback((key: string) => setFlash((f) => (f?.key === key ? null : f)), [])
  const onOrderLines = useCallback((sold: Map<number, number> | null) => setSoldOf(sold), [])

  const onPaste = (lines: PastedLine[]) => {
    setS((cur) => addPasted(cur, lines, index ?? []))
    say(`Đã thêm ${qty(lines.length)} dòng từ Excel`)
  }

  const onSourceLines = (src: SourceLine[]) => {
    const byId = new Map((index ?? []).map((p) => [p.id, p]))
    const fresh = src.filter((l) => byId.has(l.product) && !s.lines.some((x) => x.productId === l.product))
    const costOf = new Map(fresh.map((l) => [l.product, l]))
    const next = addBlank(
      s,
      fresh.map((l) => byId.get(l.product)!),
    )
    setS({ ...next, lines: next.lines.map((x) => (costOf.has(x.productId) && x.qty == null ? { ...x, unitCost: costOf.get(x.productId)!.unitCost, vatRate: costOf.get(x.productId)!.vatRate } : x)) })
    say(fresh.length ? `Đã lấy ${qty(fresh.length)} dòng từ phiếu gốc. Điền số lượng trả.` : 'Các mã của phiếu gốc đã có trên phiếu.')
  }

  // Rời trang khi chưa lưu: hỏi lại khi tải lại, đóng tab, bấm liên kết, chọn trong bảng lệnh Ctrl+K (sổ đăng ký
  // unsavedGuard), bấm Back/Forward trong quản trị (Navigation API, xem effect dưới).
  const dirtyRef = useRef(s.dirty)
  useEffect(() => {
    dirtyRef.current = s.dirty
  })
  useEffect(
    () =>
      registerUnsaved({
        dirty: () => dirtyRef.current && !skipGuard.current,
        release: () => {
          skipGuard.current = true
        },
      }),
    [],
  )

  /** Lưu bị từ chối: hỏi lại trạng thái phiếu để nói đúng nguyên nhân. Dữ liệu trên màn hình giữ nguyên. */
  const explainFailure = async (status: number, body: unknown) => {
    // REST của Payload trả 403 (không phải 401) khi đã đăng xuất: hỏi lại người đang đăng nhập để phân biệt với
    // không có quyền thật.
    if (status === 401 || status === 403) {
      // Chỉ 200 với user rỗng mới là hết phiên; lỗi khác (5xx, mất mạng) thì rơi xuống lời báo thường.
      const me = await fetch('/api/users/me', { credentials: 'include', cache: 'no-store' })
        .then(async (r) => (r.ok ? ((await r.json()) as { user?: unknown } | null) : undefined))
        .catch(() => undefined)
      if (me && !me.user) {
        setError({ text: 'Phiên đăng nhập đã hết. Đăng nhập lại ở tab khác rồi bấm Lưu nháp lần nữa.' })
        return
      }
    }
    if (id != null) {
      try {
        const res = await fetch(`/api/inventory-vouchers/${id}?depth=0&select[status]=true`, { credentials: 'include', cache: 'no-store' })
        if (res.status === 404) {
          setError({ text: 'Phiếu này không còn (đã bị xóa ở nơi khác). Dữ liệu đang gõ vẫn còn trên màn hình.' })
          return
        }
        const now = (await res.json().catch(() => null)) as { status?: string } | null
        if (now?.status === 'posted') {
          setError({ text: 'Phiếu này đã được ghi sổ ở nơi khác. Tải lại để xem.', reload: true })
          return
        }
        if (now?.status === 'cancelled') {
          setError({ text: 'Phiếu này đã bị hủy ở nơi khác. Tải lại để xem.', reload: true })
          return
        }
      } catch {
        // rơi xuống lời báo của server
      }
    }
    setError({ text: errorText(body, 'Lưu nháp không thành công. Kiểm tra lại phiếu rồi thử lại.') })
  }

  const save = async () => {
    if (savingRef.current) return
    const cs = canSave(s)
    if (!cs.ok) {
      say(cs.reason ?? 'Phiếu chưa lưu được')
      return
    }
    if (!s.dirty && id != null) {
      say('Không có thay đổi để lưu')
      return
    }
    savingRef.current = true
    setSaving(true)
    setError(null)
    const sent = s
    try {
      const res = await fetch(id ? `/api/inventory-vouchers/${id}?depth=0` : '/api/inventory-vouchers?depth=0', {
        method: id ? 'PATCH' : 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(toPayload(sent)),
      })
      const body = (await res.json().catch(() => null)) as { doc?: { id: number; amount?: number; vatAmount?: number; total?: number; lines?: { vatRate?: number | null }[] } } | null
      if (!res.ok || !body?.doc) {
        await explainFailure(res.status, body)
        return
      }
      const d = body.doc
      setServer({ amount: d.amount ?? 0, vatAmount: d.vatAmount ?? 0, total: d.total ?? 0 })
      // Server điền thuế suất cho dòng để trống; gõ thêm trong lúc lưu thì phiếu vẫn là "có thay đổi chưa lưu".
      setS((cur) => {
        const vat = d.lines?.length === sent.lines.length ? d.lines : null
        const lines = sent.lines.map((l, i) => (vat && l.vatRate == null && vat[i]?.vatRate != null ? { ...l, vatRate: vat[i].vatRate ?? null } : l))
        return cur === sent ? { ...cur, lines, dirty: false } : cur
      })
      setSavedAt(hm(new Date()))
      if (id == null) {
        setId(d.id)
        window.history.replaceState(null, '', `/admin/kho/phieu/${d.id}`)
      }
    } catch {
      setError({ text: 'Mất kết nối, phiếu chưa được lưu. Dữ liệu vẫn còn trên màn hình, thử lại khi có mạng.' })
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  // Phím tắt: Ctrl+S lưu nháp (không mở hộp lưu trang), F3 về ô thêm sản phẩm, F4 tới nhà cung cấp.
  // Cập nhật trong layout effect: Ctrl+S dưới đây đọc bản `save` của lần vẽ vừa xong ngay trong cùng sự kiện.
  const saveRef = useRef(save)
  useLayoutEffect(() => {
    saveRef.current = save
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const ctrlS = (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 's'
      // Ctrl+S không bao giờ mở hộp "Lưu trang" của trình duyệt, kể cả khi đang mở hộp thoại (lúc đó chỉ không lưu).
      if (ctrlS) e.preventDefault()
      if (document.querySelector('dialog[open]')) return
      if (ctrlS) {
        // Ô "Chưa đếm" chỉ ghi số khi rời ô: rời ô trước (vẽ lại ngay) để số vừa gõ có trong lần lưu này.
        const el = document.activeElement
        if (el instanceof HTMLInputElement && el.dataset.uncounted !== undefined) flushSync(() => el.blur())
        void saveRef.current()
      } else if (e.key === 'F3') {
        e.preventDefault()
        focusAdd()
      } else if (e.key === 'F4') {
        const sup = document.getElementById('vh-supplier')?.querySelector<HTMLElement>('input, button')
        if (sup) {
          e.preventDefault()
          sup.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [focusAdd])

  // Tải lại, đóng tab, bấm liên kết, Back/Forward khi còn thay đổi chưa lưu.
  useEffect(() => {
    if (!s.dirty) return
    // Back/Forward giữa các trang quản trị là điều hướng trong trang (Next đổi màn hình, không có beforeunload): chặn
    // bằng sự kiện `navigate` của Navigation API, hủy được với lượt lùi/tới trong cùng tài liệu. Trình duyệt chưa có
    // API này, hoặc lượt sang tài liệu khác (beforeunload lo), thì bỏ qua.
    const nav = (window as { navigation?: NavigationLike }).navigation
    const traverse = (e: Event) => {
      const n = e as NavigateEventLike
      if (skipGuard.current || n.navigationType !== 'traverse' || !n.cancelable) return
      if (window.confirm(UNSAVED_MESSAGE)) skipGuard.current = true
      else n.preventDefault()
    }
    nav?.addEventListener('navigate', traverse)
    const before = (e: BeforeUnloadEvent) => {
      if (skipGuard.current) return
      e.preventDefault()
      e.returnValue = ''
    }
    const click = (e: MouseEvent) => {
      if (skipGuard.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return
      const url = new URL(a.href, location.href)
      if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return
      if (!confirmLeave()) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    addEventListener('beforeunload', before)
    document.addEventListener('click', click, true)
    return () => {
      nav?.removeEventListener('navigate', traverse)
      removeEventListener('beforeunload', before)
      document.removeEventListener('click', click, true)
    }
  }, [s.dirty])

  const onPosted = (code: string) => {
    if (id == null) return
    skipGuard.current = true
    say(code ? `Đã ghi sổ ${code}` : 'Đã ghi sổ')
    // Đóng hộp thoại trước rồi mới điều hướng: Next giữ trang cũ (ẩn) trong bộ nhớ, một <dialog> modal còn mở ở đó
    // sẽ chặn mọi cú bấm trên trang mới. 160ms: hết hoạt ảnh thoát của hộp thoại (140ms).
    setDialog(null)
    // Tới URL thật của phiếu (phiếu mới chỉ đổi URL bằng history.replaceState) để server vẽ phiếu đã ghi sổ.
    setTimeout(() => router.replace(`/admin/kho/phieu/${id}?da-ghi-so=1`), 160)
  }

  const openPost = () => {
    setPostSeq((n) => n + 1)
    setDialog('post')
  }

  const onDeleted = () => {
    skipGuard.current = true
    setDialog(null)
    // Như sau khi ghi sổ: đóng hộp thoại trước, rồi về danh sách (có thông báo "Đã xóa phiếu nháp").
    setTimeout(() => router.push('/admin/kho/phieu?da-xoa=1'), 160)
  }

  const cs = canSave(s)
  const canPost = id != null && !s.dirty && cs.ok && !saving
  const why = !cs.ok ? cs.reason : s.dirty ? 'Lưu nháp trước khi ghi sổ' : ''
  const money: Money = s.dirty || !server ? totals(s, defaultVat) : server
  const summary = barSummary(s.type, s.lines, money)
  const saveState = saving ? 'Đang lưu…' : s.dirty ? (id ? 'Có thay đổi chưa lưu' : 'Chưa lưu') : savedAt ? `Đã lưu lúc ${savedAt}` : 'Đã lưu'
  const saveDisabled = !cs.ok || saving || (!s.dirty && id != null)
  const indexState = index ? 'ready' : indexFailed ? 'failed' : 'loading'
  // Kiểm kê mà chưa có danh mục: không im lặng bỏ lời nhắc mã chưa đếm.
  const warnings =
    dialog !== 'post'
      ? []
      : index
        ? postWarnings(s, index)
        : s.type === 'stocktake'
          ? [indexFailed ? 'Không tải được danh mục sản phẩm nên chưa biết còn mã có tồn nào chưa đếm.' : 'Đang tải danh mục sản phẩm, chưa biết còn mã có tồn nào chưa đếm.']
          : []

  return (
    <div className={styles.doc} data-voucher-doc>
      <PageHeader
        title={voucherTitle(s.type)}
        crumbs={[{ label: 'Phiếu kho', href: '/admin/kho/phieu' }, { label: t.label }]}
        description={`Chưa có số · ${saveState}`}
        actions={
          <>
            <Stamp status="draft" />
            {id != null && (
              <Button variant="ghost" href={`/nhanh/in/phieu/${id}`} {...NEW_TAB} icon={<Printer />}>
                In
              </Button>
            )}
            {id != null && (
              <Button variant="ghost" className={styles.cancelBtn} icon={<Trash />} disabled={saving} onClick={() => setDialog('delete')}>
                Xóa phiếu nháp
              </Button>
            )}
            <Button className={styles.hideSm} disabled={saveDisabled} busy={saving} onClick={save} aria-describedby={why ? 'why-top' : undefined}>
              Lưu nháp
            </Button>
            <Button variant="primary" className={styles.hideSm} disabled={!canPost} onClick={openPost} aria-describedby={why ? 'why-top' : undefined}>
              Ghi sổ
            </Button>
            {why && (
              <p className={`${styles.why} ${styles.hideSm}`} id="why-top">
                {why}
              </p>
            )}
          </>
        }
      />

      {error && (
        <Notice
          tone="danger"
          action={
            error.reload ? (
              <Button
                onClick={() => {
                  skipGuard.current = true
                  location.reload()
                }}
              >
                Tải lại
              </Button>
            ) : undefined
          }
        >
          {error.text}
        </Notice>
      )}
      {copied && s.docDate < today && <Notice tone="warn">{`Phiếu chép giữ ngày ${dmy(s.docDate)}. Đổi ngày nếu đây là phiếu mới.`}</Notice>}

      <VoucherHeaderFields
        s={s}
        today={today}
        initial={{ supplier: doc?.supplier ?? null, source: doc?.sourceVoucher ?? null, order: doc?.order ?? null }}
        onChange={(patch) => setS((cur) => setFields(cur, patch))}
        onOrderLines={onOrderLines}
        onSourceLines={onSourceLines}
        index={indexState}
      />

      <LineGrid
        type={s.type}
        lines={s.lines}
        view={view}
        setView={setView}
        title={LINES_TITLE[s.type]}
        lastCostOf={lastCostOf}
        soldOf={soldOf}
        uncountedList={uncountedList}
        indexState={indexState}
        flash={flash}
        onFlashed={onFlashed}
        onChange={onChange}
        onRemove={onRemove}
        onEnterQty={onEnterQty}
        onEnterCost={onEnterCost}
        onCount={onCount}
        addBox={<AddLineBox items={addItems} loading={!index && !indexFailed} failed={indexFailed} soldOf={soldOf} boxRef={addRef} onPick={onPick} onPaste={() => setDialog('paste')} />}
      />
      <div className={`${styles.panel} ${styles.footRow}`}>
        <ul className={styles.keys} aria-label="Phím tắt">
          <li>
            <kbd>Enter</kbd> thêm dòng, sang ô kế
          </li>
          <li>
            <kbd>Ctrl</kbd>
            <kbd>S</kbd> lưu nháp
          </li>
          <li>
            <kbd>F3</kbd> về ô thêm sản phẩm
          </li>
          {(s.type === 'purchase' || s.type === 'purchase_return') && (
            <li>
              <kbd>F4</kbd> tới nhà cung cấp
            </li>
          )}
          <li>Gõ lại cùng mã thì cộng 1</li>
        </ul>
        <TotalsPanel type={s.type} lines={s.lines} money={money} />
      </div>

      <div className={styles.editbar} data-testid="edit-bar">
        <div className={styles.tot}>
          {summary.label}
          <b>{summary.value}</b>
        </div>
        <Button disabled={saveDisabled} busy={saving} onClick={save} aria-describedby={why ? 'why-bar' : undefined}>
          Lưu nháp
        </Button>
        <Button variant="primary" disabled={!canPost} onClick={openPost} aria-describedby={why ? 'why-bar' : undefined}>
          Ghi sổ
        </Button>
        {why && (
          <span className={styles.sr} id="why-bar">
            {why}
          </span>
        )}
      </div>

      <PasteDialog open={dialog === 'paste'} onClose={() => setDialog(null)} type={s.type} index={index ?? []} onAdd={onPaste} />
      {id != null && <DeleteDraftDialog open={dialog === 'delete'} onClose={() => setDialog(null)} id={id} onDeleted={onDeleted} />}
      {id != null && <PostDialog key={postSeq} open={dialog === 'post'} onClose={() => setDialog(null)} id={id} type={s.type} docDate={s.docDate} warnings={warnings} onPosted={onPosted} />}

      <div className={styles.toast} role="status" aria-live="polite" data-hidden={toast ? undefined : ''}>
        {toast?.text}
      </div>
    </div>
  )
}

/** Phiếu kho: nháp thì soạn được; đã ghi sổ hoặc đã hủy thì chỉ đọc. */
export function VoucherEditor(props: VoucherEditorProps) {
  const { justPosted, ...rest } = props
  if (props.doc && props.doc.status !== 'draft') return <VoucherReadonly doc={props.doc} justPosted={justPosted} />
  return <DraftEditor {...rest} />
}
