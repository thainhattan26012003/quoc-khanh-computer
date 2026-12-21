'use client'

import { Plus } from '@phosphor-icons/react/dist/ssr'
import { useEffect, useId, useRef, useState } from 'react'

import { Button } from '@/components/staff/ui/Button'
import { Combobox } from '@/components/staff/ui/Combobox'
import { Dialog } from '@/components/staff/ui/Dialog'
import { dmy } from '@/components/staff/ui/fmt'
import { Notice } from '@/components/staff/ui/Notice'

import { errorText, isTaxed, type EditorState } from './editorState'
import styles from './VoucherEditor.module.css'

type Ref = { id: number; label: string }
export type HeaderInitial = { supplier: { id: number; name: string } | null; source: { id: number; code: string | null } | null; order: { id: number; code: string } | null }
export type SourceLine = { product: number; unitCost: number | null; vatRate: number | null }

type Supplier = { id: number; name: string }
const SUPPLIER_KEYS = ['name']

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { credentials: 'include', cache: 'no-store' })
  if (!res.ok) throw new Error(String(res.status))
  return res.json()
}

const idOf = (v: unknown): number | null => (typeof v === 'number' ? v : v && typeof v === 'object' && typeof (v as { id?: unknown }).id === 'number' ? (v as { id: number }).id : null)

/** Hộp thoại "Thêm nhà cung cấp": 5 trường như collection Nhà cung cấp, rồi `POST /api/suppliers`. */
function SupplierDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (s: Supplier) => void }) {
  const [f, setF] = useState({ name: '', taxCode: '', phone: '', address: '', note: '' })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const base = useId()
  const field = (k: keyof typeof f, label: string, area = false) => (
    <>
      <label className={styles.dlgField} htmlFor={`${base}-${k}`}>
        {label}
      </label>
      {area ? (
        <textarea id={`${base}-${k}`} className={styles.textarea} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
      ) : (
        <input id={`${base}-${k}`} className={styles.input} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
      )}
    </>
  )
  const save = async () => {
    if (!f.name.trim()) {
      setError('Cần tên nhà cung cấp')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const data = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || null]))
      const res = await fetch('/api/suppliers?depth=0', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      const body = (await res.json().catch(() => null)) as { doc?: Supplier } | null
      if (res.ok && body?.doc) {
        onCreated({ id: body.doc.id, name: body.doc.name })
        setF({ name: '', taxCode: '', phone: '', address: '', note: '' })
        return
      }
      setError(errorText(body, 'Chưa thêm được nhà cung cấp. Thử lại sau.'))
    } catch {
      setError('Mất kết nối, chưa thêm được nhà cung cấp.')
    } finally {
      setBusy(false)
    }
  }
  // Bỏ (hoặc Esc): xóa các ô và lời báo, lần mở sau là hộp trống.
  const close = () => {
    if (busy) return
    setF({ name: '', taxCode: '', phone: '', address: '', note: '' })
    setError(null)
    onClose()
  }
  return (
    <Dialog
      open={open}
      onClose={close}
      title="Thêm nhà cung cấp"
      footer={
        <>
          <Button onClick={close} disabled={busy}>
            Bỏ
          </Button>
          <Button variant="primary" busy={busy} onClick={save}>
            Thêm nhà cung cấp
          </Button>
        </>
      }
    >
      {field('name', 'Tên')}
      {field('taxCode', 'Mã số thuế')}
      {field('phone', 'Số điện thoại')}
      {field('address', 'Địa chỉ')}
      {field('note', 'Ghi chú', true)}
      {error && (
        <p className={styles.errText} role="alert">
          {error}
        </p>
      )}
    </Dialog>
  )
}

/** Nhà cung cấp: gõ là tìm trong danh sách (`GET /api/suppliers?limit=0&depth=0`), kèm "Thêm". F4 đưa tiêu điểm tới đây. */
function SupplierField({ value, initial, onPick }: { value: number | null; initial: Supplier | null; onPick: (s: Supplier | null) => void }) {
  const [list, setList] = useState<Supplier[]>(initial ? [initial] : [])
  const [failed, setFailed] = useState(false)
  const [adding, setAdding] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    getJson('/api/suppliers?limit=0&depth=0&sort=name')
      .then((b) => setList(((b as { docs?: Supplier[] }).docs ?? []).map((s) => ({ id: s.id, name: s.name }))))
      .catch(() => setFailed(true))
  }, [])
  const picked = value == null ? null : (list.find((s) => s.id === value) ?? (initial?.id === value ? initial : { id: value, name: `Nhà cung cấp #${value}` }))

  return (
    <div className={`${styles.field} ${styles.w3} ${styles.full}`} id="vh-supplier">
      <span className={styles.label} aria-hidden="true">
        Nhà cung cấp
      </span>
      {picked ? (
        <div className={styles.picked}>
          <span data-testid="supplier-picked">{picked.name}</span>
          <Button
            variant="ghost"
            aria-label={`Đổi nhà cung cấp ${picked.name}`}
            onClick={() => {
              onPick(null)
              requestAnimationFrame(() => box.current?.querySelector('input')?.focus())
            }}
          >
            Đổi
          </Button>
        </div>
      ) : (
        <div className={styles.supRow}>
          <div ref={box}>
            <Combobox items={list} keys={SUPPLIER_KEYS} toLabel={(s) => s.name} render={(s) => s.name} onPick={(s) => onPick(s)} placeholder="Gõ tên nhà cung cấp…" label="Nhà cung cấp" />
          </div>
          <Button icon={<Plus />} onClick={() => setAdding(true)}>
            Thêm
          </Button>
        </div>
      )}
      {failed && <span className={styles.errText}>Không tải được danh sách nhà cung cấp.</span>}
      <SupplierDialog
        open={adding}
        onClose={() => setAdding(false)}
        onCreated={(s) => {
          setList((l) => [...l, s].sort((a, b) => a.name.localeCompare(b.name, 'vi')))
          onPick(s)
          setAdding(false)
        }}
      />
    </div>
  )
}

/**
 * Ô chọn tìm từ xa (đơn hàng gốc, phiếu nhập gốc): gõ là gọi REST của Payload (đợi 250ms), ↑ ↓ chọn, Enter lấy,
 * Esc đóng. Danh sách hiện ngay khi có kết quả, không hoạt ảnh (H6: mở do gõ phím).
 */
function RemotePicker({ label, placeholder, value, search, onPick }: { label: string; placeholder: string; value: Ref | null; search: (q: string) => Promise<Ref[]>; onPick: (r: Ref | null) => void }) {
  const id = useId()
  const [q, setQ] = useState('')
  const [items, setItems] = useState<Ref[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [act, setAct] = useState(0)
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const term = q.trim().replace(/[\u0000-\u001f\u007f]/g, '')
    if (!term) return
    let live = true
    const t = setTimeout(() => {
      search(term)
        .then((r) => {
          if (!live) return
          setFailed(false)
          setItems(r)
          setAct(0)
        })
        .catch(() => {
          if (!live) return
          setItems(null)
          setFailed(true)
        })
    }, 250)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [q, search, attempt])

  if (value) {
    return (
      <div className={styles.picked}>
        <span className={styles.mono}>{value.label}</span>
        <Button
          variant="ghost"
          aria-label={`Đổi ${label.toLowerCase()} ${value.label}`}
          onClick={() => {
            onPick(null)
            requestAnimationFrame(() => box.current?.querySelector('input')?.focus())
          }}
        >
          Đổi
        </Button>
      </div>
    )
  }
  const shown = q.trim() && !failed ? items : null
  const expanded = open && shown !== null
  return (
    <div className={styles.remote} ref={box}>
      <input
        className={styles.input}
        role="combobox"
        aria-label={label}
        aria-expanded={expanded}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={expanded && shown?.length ? `${id}-${act}` : undefined}
        autoComplete="off"
        placeholder={placeholder}
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
          setFailed(false)
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          const n = expanded ? (shown?.length ?? 0) : 0
          if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && n) {
            e.preventDefault()
            setOpen(true)
            setAct((act + (e.key === 'ArrowDown' ? 1 : -1) + n) % n)
          } else if (e.key === 'Enter' && expanded && n) {
            e.preventDefault()
            onPick(shown![act])
            setQ('')
            setItems(null)
          } else if (e.key === 'Escape' && q) {
            e.preventDefault()
            setQ('')
            setItems(null)
          }
        }}
      />
      {expanded && (
        <ul id={`${id}-list`} role="listbox" aria-label={label}>
          {shown!.length ? (
            shown!.map((r, i) => (
              <li
                key={r.id}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === act}
                onMouseDown={(e) => {
                  e.preventDefault()
                  onPick(r)
                  setQ('')
                  setItems(null)
                }}
              >
                {r.label}
              </li>
            ))
          ) : (
            <li className={styles.none} role="option" aria-selected={false} aria-disabled="true">
              Không có mục nào khớp “{q.trim()}”.
            </li>
          )}
        </ul>
      )}
      {failed && q.trim() !== '' && (
        <p className={styles.remoteErr} role="alert">
          Không tải được danh sách. Thử lại.
          <Button
            onClick={() => {
              setFailed(false)
              setOpen(true)
              setAttempt((n) => n + 1)
              box.current?.querySelector('input')?.focus()
            }}
          >
            Thử lại
          </Button>
        </p>
      )}
    </div>
  )
}

type OrderDoc = { id: number; code: string; customerName?: string; lines?: { product: unknown; qty: number }[] }
type VoucherRest = { id: number; code: string | null; docDate: string; lines?: { product: unknown; unitCost?: number | null; vatRate?: number | null }[] }

const searchOrders = async (q: string): Promise<Ref[]> => {
  const b = (await getJson(`/api/orders?where[code][like]=${encodeURIComponent(q)}&limit=8&depth=0&sort=-createdAt&select[code]=true&select[customerName]=true`)) as { docs?: OrderDoc[] }
  return (b.docs ?? []).map((o) => ({ id: o.id, label: o.customerName ? `${o.code} · ${o.customerName}` : o.code }))
}
const searchSources = async (q: string): Promise<Ref[]> => {
  const b = (await getJson(
    `/api/inventory-vouchers?where[type][equals]=purchase&where[status][equals]=posted&where[code][like]=${encodeURIComponent(q)}&limit=8&depth=0&sort=-docDate&select[code]=true&select[docDate]=true`,
  )) as { docs?: VoucherRest[] }
  return (b.docs ?? []).map((v) => ({ id: v.id, label: `${v.code ?? `#${v.id}`} · ${dmy(v.docDate)}` }))
}

/**
 * Trường đầu phiếu theo loại, đúng như collection: NM/TL có nhà cung cấp + hóa đơn; TL thêm phiếu nhập gốc;
 * KT có đơn hàng gốc; XH có lý do; DK/KK chỉ có ngày.
 */
export function VoucherHeaderFields({
  s,
  today,
  initial,
  onChange,
  onOrderLines,
  onSourceLines,
  index,
}: {
  s: EditorState
  today: string
  initial: HeaderInitial
  onChange: (patch: Partial<EditorState>) => void
  onOrderLines: (sold: Map<number, number> | null) => void
  onSourceLines: (lines: SourceLine[]) => void
  /** Danh mục sản phẩm của trình soạn: "Lấy dòng từ phiếu gốc" cần nó để biết mã nào còn bán. */
  index: 'loading' | 'ready' | 'failed'
}) {
  const [order, setOrder] = useState<Ref | null>(initial.order ? { id: initial.order.id, label: initial.order.code } : null)
  const [source, setSource] = useState<Ref | null>(initial.source ? { id: initial.source.id, label: initial.source.code ?? `#${initial.source.id}` } : null)
  const [sourceBusy, setSourceBusy] = useState(false)
  const [sourceError, setSourceError] = useState<string | null>(null)
  const base = useId()
  const taxed = isTaxed(s.type)

  // Phiếu khách trả: số đã bán của từng mã trên đơn gốc (ô thêm sản phẩm chỉ gợi ý các mã này).
  const orderId = s.type === 'customer_return' ? s.orderId : null
  useEffect(() => {
    if (orderId == null) {
      onOrderLines(null)
      return
    }
    let live = true
    getJson(`/api/orders/${orderId}?depth=0`)
      .then((b) => {
        if (!live) return
        const sold = new Map<number, number>()
        for (const l of (b as OrderDoc).lines ?? []) {
          const pid = idOf(l.product)
          if (pid != null) sold.set(pid, (sold.get(pid) ?? 0) + (l.qty ?? 0))
        }
        onOrderLines(sold)
      })
      .catch(() => live && onOrderLines(null))
    return () => {
      live = false
    }
  }, [orderId, onOrderLines])

  const takeSource = async () => {
    if (!s.sourceVoucherId) return
    setSourceBusy(true)
    setSourceError(null)
    try {
      const v = (await getJson(`/api/inventory-vouchers/${s.sourceVoucherId}?depth=0`)) as VoucherRest
      onSourceLines((v.lines ?? []).flatMap((l) => {
        const product = idOf(l.product)
        return product == null ? [] : [{ product, unitCost: l.unitCost ?? null, vatRate: l.vatRate ?? null }]
      }))
    } catch {
      setSourceError('Không lấy được dòng của phiếu gốc. Thử lại sau.')
    } finally {
      setSourceBusy(false)
    }
  }

  return (
    <section className={styles.panel} aria-labelledby="info-h">
      <div className={styles.panelHead}>
        <h2 id="info-h">Thông tin phiếu</h2>
      </div>
      <div className={styles.fields}>
        <label className={`${styles.field} ${styles.w1}`}>
          <span className={styles.label}>Ngày chứng từ</span>
          <input className={styles.input} type="date" max={today} required value={s.docDate} onChange={(e) => e.target.value && onChange({ docDate: e.target.value })} />
        </label>

        {taxed && (
          <>
            <SupplierField value={s.supplierId} initial={initial.supplier} onPick={(x) => onChange({ supplierId: x?.id ?? null })} />
            <label className={`${styles.field} ${styles.w1} ${styles.rowStart}`}>
              <span className={styles.label}>Ký hiệu hóa đơn</span>
              <input className={`${styles.input} ${styles.mono}`} maxLength={20} value={s.invoiceSymbol} onChange={(e) => onChange({ invoiceSymbol: e.target.value })} />
            </label>
            <label className={`${styles.field} ${styles.w1}`}>
              <span className={styles.label}>Số hóa đơn</span>
              <input className={`${styles.input} ${styles.mono}`} maxLength={20} value={s.invoiceNo} onChange={(e) => onChange({ invoiceNo: e.target.value })} />
            </label>
            <label className={`${styles.field} ${styles.w1}`}>
              <span className={styles.label}>Ngày hóa đơn</span>
              <input className={styles.input} type="date" max={today} value={s.invoiceDate} onChange={(e) => onChange({ invoiceDate: e.target.value })} />
            </label>
          </>
        )}

        {s.type === 'purchase_return' && (
          <div className={`${styles.field} ${styles.w3} ${styles.full}`}>
            <span className={styles.label} aria-hidden="true">
              Phiếu nhập gốc
            </span>
            <RemotePicker
              label="Phiếu nhập gốc"
              placeholder="Gõ số phiếu nhập, vd. NM-2612"
              value={source}
              search={searchSources}
              onPick={(r) => {
                setSource(r)
                onChange({ sourceVoucherId: r?.id ?? null })
              }}
            />
            {source && (
              <div>
                <Button busy={sourceBusy} disabled={index !== 'ready'} onClick={takeSource} aria-describedby={index !== 'ready' ? `${base}-src-wait` : undefined}>
                  Lấy dòng từ phiếu gốc
                </Button>
                {index !== 'ready' && (
                  <span className={index === 'failed' ? styles.errText : styles.small} id={`${base}-src-wait`}>
                    {index === 'failed' ? 'Không tải được danh mục sản phẩm. Tải lại trang rồi thử lại.' : 'Đang tải danh mục sản phẩm…'}
                  </span>
                )}
              </div>
            )}
            {sourceError && <span className={styles.errText}>{sourceError}</span>}
          </div>
        )}

        {s.type === 'customer_return' && (
          <div className={`${styles.field} ${styles.w3} ${styles.full}`}>
            <span className={styles.label} aria-hidden="true">
              Đơn hàng gốc
            </span>
            <RemotePicker
              label="Đơn hàng gốc"
              placeholder="Gõ mã đơn"
              value={order}
              search={searchOrders}
              onPick={(r) => {
                setOrder(r)
                onChange({ orderId: r?.id ?? null })
              }}
            />
          </div>
        )}

        {s.type === 'write_off' && (
          <div className={`${styles.field} ${styles.full}`}>
            <label className={styles.label} htmlFor={`${base}-reason`}>
              Lý do xuất hủy
            </label>
            <textarea id={`${base}-reason`} className={styles.textarea} rows={2} value={s.reason} onChange={(e) => onChange({ reason: e.target.value })} />
          </div>
        )}

        {(s.type === 'opening' || s.type === 'stocktake') && (
          <div className={`${styles.field} ${styles.full}`}>
            <Notice tone="info">
              {s.type === 'opening' ? 'Số lượng là tồn thực có lúc bắt đầu dùng kho, đơn giá là giá vốn.' : 'Số lượng là số đếm thực tế, không phải số chênh lệch.'}
            </Notice>
          </div>
        )}
      </div>
    </section>
  )
}
