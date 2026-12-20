'use client'

import { Copy, Printer, Trash } from '@phosphor-icons/react/dist/ssr'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/staff/ui/Button'
import { DataTable, type Column } from '@/components/staff/ui/DataTable'
import { dmy, dmyHm, money, qty, signedMoney, signedQty } from '@/components/staff/ui/fmt'
import { Notice } from '@/components/staff/ui/Notice'
import { PageHeader } from '@/components/staff/ui/PageHeader'
import { VOUCHER_TYPES } from '@/lib/inventory/voucherTypes'
import type { VoucherDoc, VoucherDocLine } from '@/lib/staff/voucherDoc'

import { CancelDialog } from './CancelDialog'
import { errorText, fromDoc, isPriced, isSet, isTaxed, LINES_TITLE, voucherTitle } from './editorState'
import { Pager, PAGE_SIZE, PAGED_FROM } from './LineGrid'
import { Stamp } from './Stamp'
import { TotalsPanel } from './TotalsPanel'
import styles from './VoucherEditor.module.css'

/** Mở trang in ở tab mới: Button chuyển mọi thuộc tính khác sang liên kết. */
export const NEW_TAB = { target: '_blank', rel: 'noopener noreferrer' } as Record<string, string>

type Movement = VoucherDoc['movements'][number]
const WHAT: Record<VoucherDoc['history'][number]['what'], string> = { created: 'lập phiếu', posted: 'ghi sổ', cancelled: 'hủy phiếu' }

const tone = (x: number | null) => (x == null ? undefined : x > 0 ? styles.pos : x < 0 ? styles.neg : undefined)

function lineColumns(doc: VoucherDoc): Column<VoucherDocLine & { n: number }>[] {
  const t = doc.type
  const cols: Column<VoucherDocLine & { n: number }>[] = [
    { key: 'n', header: '#', width: '44px', cell: (l) => <span className={styles.muted}>{l.n}</span> },
    { key: 'sku', header: 'SKU', cell: (l) => <span className={styles.mono}>{l.sku}</span> },
    { key: 'name', header: 'Tên hàng', cell: (l) => l.name },
  ]
  if (t === 'stocktake') {
    // Phiếu nháp không tới đây; với phiếu đã ghi sổ, "tồn sổ" lúc này không còn là tồn lúc đếm: chỉ hiện số đếm.
    cols.push({ key: 'qty', header: 'Thực đếm', align: 'right', cell: (l) => qty(l.qty ?? 0) })
  } else {
    cols.push({ key: 'qty', header: isSet(t) ? 'Số lượng tồn' : 'Số lượng', align: 'right', cell: (l) => qty(l.qty ?? 0) })
  }
  if (isPriced(t)) cols.push({ key: 'cost', header: t === 'opening' ? 'Đơn giá vốn' : 'Đơn giá chưa VAT', align: 'right', cell: (l) => (l.unitCost == null ? '—' : money(l.unitCost)) })
  if (isTaxed(t)) cols.push({ key: 'vat', header: 'VAT', align: 'right', cell: (l) => (l.vatRate == null ? '—' : `${l.vatRate}%`) })
  if (isPriced(t)) cols.push({ key: 'tot', header: 'Thành tiền', align: 'right', cell: (l) => (l.qty == null || l.unitCost == null ? '—' : money(Math.round(l.qty * l.unitCost))) })
  return cols
}

const MOVE_COLS: Column<Movement>[] = [
  { key: 'at', header: 'Thời điểm', cell: (m) => <span className={`${styles.num} ${m.cancelled ? styles.struck : ''}`}>{dmyHm(m.occurredAt)}</span> },
  {
    key: 'p',
    header: 'Sản phẩm',
    cell: (m) => (
      <span className={m.cancelled ? styles.struck : undefined}>
        <span className={styles.mono}>{m.sku}</span> {m.name}
      </span>
    ),
  },
  { key: 'reason', header: 'Lý do', cell: (m) => (m.cancelled ? `${m.reasonLabel} (đã hủy)` : m.reasonLabel) },
  { key: 'chg', header: 'Đổi', align: 'right', cell: (m) => <span className={tone(m.qtyChange)}>{signedQty(m.qtyChange)}</span> },
  { key: 'cost', header: 'Đơn giá', align: 'right', cell: (m) => (m.unitCost == null ? '—' : money(m.unitCost)) },
  { key: 'val', header: 'Giá trị đổi', align: 'right', cell: (m) => (m.valueChange == null ? '—' : <span className={tone(m.valueChange)}>{signedMoney(m.valueChange)}</span>) },
  { key: 'after', header: 'Tồn sau', align: 'right', cell: (m) => (m.qtyAfter == null ? '—' : qty(m.qtyAfter)) },
  { key: 'vafter', header: 'Giá trị sau', align: 'right', cell: (m) => (m.valueAfter == null ? '—' : money(m.valueAfter)) },
]

/**
 * Phiếu đã ghi sổ hoặc đã hủy: chỉ đọc, con dấu, lịch sử, dòng sổ kho của phiếu. Hành động: In, Chép thành phiếu mới,
 * Hủy phiếu (chỉ phiếu đã ghi sổ; bắt nhập lý do).
 */
export function VoucherReadonly({ doc, justPosted: posted }: { doc: VoucherDoc; justPosted: boolean }) {
  const router = useRouter()
  const [justPosted, setJustPosted] = useState(posted)
  const [justCancelled, setJustCancelled] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [copyBusy, setCopyBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const copying = useRef(false)
  const t = VOUCHER_TYPES[doc.type]

  // Vừa ghi sổ (`?da-ghi-so=1`): đóng dấu một lần; bỏ tham số khỏi URL để tải lại không đóng dấu lần nữa.
  useEffect(() => {
    if (!posted) return
    window.scrollTo({ top: 0 })
    window.history.replaceState(null, '', location.pathname)
  }, [posted])

  const copy = async () => {
    if (copying.current) return
    copying.current = true
    setCopyBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/inventory-vouchers/${doc.id}/copy`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      const body = (await res.json().catch(() => null)) as { id?: number } | null
      if (res.ok && body?.id) {
        router.push(`/admin/kho/phieu/${body.id}?chep=1`)
        return
      }
      setError(errorText(body, 'Chép phiếu không thành công. Thử lại sau.'))
    } catch {
      setError('Mất kết nối, chưa chép được phiếu.')
    }
    copying.current = false
    setCopyBusy(false)
  }

  const lines = doc.lines.map((l, i) => ({ ...l, n: i + 1 }))
  const isPaged = lines.length > PAGED_FROM
  const pages = isPaged ? Math.ceil(lines.length / PAGE_SIZE) : 1
  const shown = isPaged ? lines.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) : lines
  const state = fromDoc(doc)
  const cancelled = doc.history.find((h) => h.what === 'cancelled')

  return (
    <div className={styles.doc} data-voucher-doc>
      <PageHeader
        title={`${voucherTitle(doc.type)}${doc.code ? ` ${doc.code}` : ''}`}
        crumbs={[{ label: 'Phiếu kho', href: '/admin/kho/phieu' }, { label: t.label }]}
        description="Chỉ đọc. Muốn sửa thì hủy phiếu rồi chép thành phiếu mới."
        actions={
          <>
            <Stamp status={doc.status} slam={justPosted} />
            <Button href={`/nhanh/in/phieu/${doc.id}`} {...NEW_TAB} icon={<Printer />}>
              In
            </Button>
            <Button icon={<Copy />} busy={copyBusy} onClick={copy}>
              Chép thành phiếu mới
            </Button>
            {doc.status === 'posted' && (
              <Button icon={<Trash />} className={styles.cancelBtn} onClick={() => setCancelOpen(true)}>
                Hủy phiếu
              </Button>
            )}
          </>
        }
      />

      {justPosted && doc.status === 'posted' && (
        <Notice tone="ok">
          Đã ghi sổ <span className={styles.mono}>{doc.code}</span>. Tồn của {qty(new Set(doc.lines.map((l) => l.productId)).size)} mã đã cập nhật.
        </Notice>
      )}
      {doc.status === 'cancelled' && (
        <Notice tone={justCancelled ? 'ok' : 'info'} title={justCancelled ? `Đã hủy ${doc.code ?? 'phiếu'}` : 'Phiếu đã hủy'}>
          Lý do: {cancelled?.note ?? '—'}
        </Notice>
      )}
      {error && <Notice tone="danger">{error}</Notice>}

      <section className={styles.panel} aria-labelledby="ro-info-h">
        <div className={styles.panelHead}>
          <h2 id="ro-info-h">Thông tin phiếu</h2>
        </div>
        <dl className={styles.fields}>
          <div className={`${styles.field} ${styles.w1}`}>
            <dt className={styles.label}>Ngày chứng từ</dt>
            <dd className={styles.ro}>{dmy(doc.docDate)}</dd>
          </div>
          {isTaxed(doc.type) && (
            <>
              <div className={`${styles.field} ${styles.w3} ${styles.full}`}>
                <dt className={styles.label}>Nhà cung cấp</dt>
                <dd className={styles.ro}>{doc.supplier?.name ?? '—'}</dd>
              </div>
              <div className={`${styles.field} ${styles.w1} ${styles.rowStart}`}>
                <dt className={styles.label}>Ký hiệu hóa đơn</dt>
                <dd className={`${styles.ro} ${styles.mono}`}>{doc.invoiceSymbol ?? '—'}</dd>
              </div>
              <div className={`${styles.field} ${styles.w1}`}>
                <dt className={styles.label}>Số hóa đơn</dt>
                <dd className={`${styles.ro} ${styles.mono}`}>{doc.invoiceNo ?? '—'}</dd>
              </div>
              <div className={`${styles.field} ${styles.w1}`}>
                <dt className={styles.label}>Ngày hóa đơn</dt>
                <dd className={styles.ro}>{doc.invoiceDate ? dmy(doc.invoiceDate) : '—'}</dd>
              </div>
            </>
          )}
          {doc.type === 'purchase_return' && (
            <div className={`${styles.field} ${styles.w3}`}>
              <dt className={styles.label}>Phiếu nhập gốc</dt>
              <dd className={styles.ro}>{doc.sourceVoucher ? <Link href={`/admin/kho/phieu/${doc.sourceVoucher.id}`} className={styles.mono}>{doc.sourceVoucher.code ?? `#${doc.sourceVoucher.id}`}</Link> : '—'}</dd>
            </div>
          )}
          {doc.type === 'customer_return' && (
            <div className={`${styles.field} ${styles.w3}`}>
              <dt className={styles.label}>Đơn hàng gốc</dt>
              <dd className={styles.ro}>{doc.order ? <Link href={`/admin/collections/orders/${doc.order.id}`} className={styles.mono}>{doc.order.code}</Link> : '—'}</dd>
            </div>
          )}
          {doc.type === 'write_off' && (
            <div className={`${styles.field} ${styles.full}`}>
              <dt className={styles.label}>Lý do xuất hủy</dt>
              <dd className={styles.ro}>{doc.reason ?? '—'}</dd>
            </div>
          )}
        </dl>
      </section>

      <section className={styles.panel} aria-labelledby="ro-lines-h">
        <div className={styles.panelHead}>
          <h2 id="ro-lines-h">
            {LINES_TITLE[doc.type]} <span className={styles.count}>· {qty(lines.length)} dòng</span>
          </h2>
        </div>
        <DataTable columns={lineColumns(doc)} rows={shown} rowKey={(l) => l.n} caption="Các dòng hàng của phiếu" empty="Phiếu không có dòng nào." capHeight={isPaged} />
        {isPaged && <Pager page={page} pages={pages} total={lines.length} unit="dòng" onPage={setPage} />}
        <div className={styles.footRow}>
          <span />
          {doc.type === 'stocktake' ? (
            <dl className={styles.totals}>
              <dt className={styles.grand}>Giá trị chênh</dt>
              <dd className={styles.grand}>
                {signedMoney(doc.movements.filter((m) => m.reason === 'stocktake' && !m.cancelled).reduce((s, m) => s + (m.valueChange ?? 0), 0))}
              </dd>
            </dl>
          ) : (
            <TotalsPanel type={doc.type} lines={state.lines} money={{ amount: doc.amount ?? 0, vatAmount: doc.vatAmount ?? 0, total: doc.total ?? 0 }} />
          )}
        </div>
      </section>

      <section className={styles.panel} aria-labelledby="hist-h">
        <div className={styles.panelHead}>
          <h2 id="hist-h">Lịch sử</h2>
        </div>
        <div className={styles.panelBody}>
          <ul className={styles.history}>
            {doc.history.map((h) => (
              <li key={`${h.what}-${h.at}`}>
                <time dateTime={h.at}>{dmyHm(h.at)}</time>
                <span>
                  <b>{h.who ?? 'Không rõ'}</b> {WHAT[h.what]}
                  {h.note ? `. Lý do: ${h.note}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={styles.panel} aria-labelledby="mov-h">
        <div className={styles.panelHead}>
          <h2 id="mov-h">Dòng sổ kho của phiếu</h2>
          {doc.code && <Link href={`/admin/kho/so-kho?code=${encodeURIComponent(doc.code)}`}>Xem trong sổ kho</Link>}
        </div>
        <DataTable columns={MOVE_COLS} rows={doc.movements} rowKey={(m) => m.id} caption="Dòng sổ kho của phiếu" empty="Phiếu chưa có dòng sổ kho." capHeight={doc.movements.length > 20} />
      </section>

      {doc.status === 'posted' && (
        <CancelDialog
          open={cancelOpen}
          onClose={() => setCancelOpen(false)}
          id={doc.id}
          code={doc.code}
          onCancelled={() => {
            setCancelOpen(false)
            setJustPosted(false)
            setJustCancelled(true)
            router.refresh()
          }}
        />
      )}
    </div>
  )
}
