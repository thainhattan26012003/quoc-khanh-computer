'use client'

import { DownloadSimple } from '@phosphor-icons/react/dist/ssr'
import { useId, useRef, useState } from 'react'

import { Notice, VoucherTypeChip } from '@/components/staff/ui'

import styles from '../Excel.module.css'
import { DropZone } from './DropZone'
import { ResultPanel, summaryOf, type Outcome, type RowMsg } from './ResultPanel'

export type ExcelKind = 'products' | 'opening' | 'stocktake'

const MAX_BYTES = 5 * 1024 * 1024 // như endpoint

type Card = {
  title: string
  desc: string
  download: { step: string; label: string; href: string; file: string }
  edit: { step: string; hint: string }
  upload: string
}

const CARDS: Record<ExcelKind, Card> = {
  products: {
    title: 'Sản phẩm',
    desc: 'Sửa giá, tên, trạng thái',
    download: { step: 'Tải file hiện tại', label: 'Tải file sản phẩm', href: '/api/products/export', file: 'san-pham.xlsx' },
    edit: { step: 'Sửa trong Excel', hint: 'Giữ cột SKU. Ô giá ghi “Liên hệ” thì giữ chế độ báo giá; sản phẩm mới cần Trạng thái “Đã đăng” để hiện trên web.' },
    upload: 'Tải file lên để xem trước',
  },
  opening: {
    title: 'Tồn đầu kỳ',
    desc: 'Số lượng và giá nhập',
    download: { step: 'Tải file mẫu', label: 'Tải file mẫu', href: '/api/inventory-vouchers/template?type=opening', file: 'ton-dau-ky-mau.xlsx' },
    edit: { step: 'Điền số lượng, giá', hint: 'Giá nhập chưa VAT. Ô số lượng trống thì bỏ qua mã đó.' },
    upload: 'Tải file lên',
  },
  stocktake: {
    title: 'Kiểm kê',
    desc: 'Số đếm thực tế',
    download: { step: 'Tải file mẫu', label: 'Tải file mẫu', href: '/api/inventory-vouchers/template?type=stocktake', file: 'kiem-ke-mau.xlsx' },
    edit: { step: 'Điền số đếm', hint: 'Ô để trống thì không kiểm mã đó.' },
    upload: 'Tải file lên',
  },
}

const VOUCHER_LABEL: Record<ExcelKind, string> = { products: '', opening: 'tồn đầu kỳ', stocktake: 'kiểm kê' }

type Sent = { ok: true; status: number; body: Record<string, unknown> } | { ok: false; outcome: Outcome }

/** Gửi form, đổi mọi kiểu hỏng (mất mạng, hết phiên, file sai) thành một câu tiếng Việt. */
async function send(url: string, fd: FormData): Promise<Sent> {
  let res: Response
  try {
    res = await fetch(url, { method: 'POST', body: fd, credentials: 'same-origin' })
  } catch {
    return { ok: false, outcome: { kind: 'failure', message: 'Mất kết nối. Kiểm tra mạng rồi tải file lên lại.' } }
  }
  if (res.status === 401) return { ok: false, outcome: { kind: 'failure', message: 'Phiên đăng nhập đã hết. Tải lại trang để đăng nhập rồi thử lại.' } }
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>
  return { ok: true, status: res.status, body }
}

const rows = (v: unknown): RowMsg[] => (Array.isArray(v) ? (v as RowMsg[]) : [])
const failure = (body: Record<string, unknown>): Outcome => ({
  kind: 'failure',
  message: typeof body.message === 'string' ? body.message : 'Không nhập được file. Thử lại sau.',
})

/**
 * Một thẻ của trang Excel: ba bước (tải file, sửa, tải lên) và khối kết quả. Trả về hai phần tử anh em (thẻ và kết
 * quả) để lưới của trang xếp kết quả xuống dưới cả ba thẻ ở màn rộng.
 */
export function ExcelCard({ kind }: { kind: ExcelKind }) {
  const card = CARDS[kind]
  const headingId = useId()
  const optId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [createMissing, setCreateMissing] = useState(false)
  const [busy, setBusy] = useState<'reading' | 'applying' | null>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(null)

  async function preview(f: File, create: boolean) {
    const fd = new FormData()
    fd.set('file', f)
    fd.set('dryRun', '1')
    if (create) fd.set('createMissing', '1')
    const sent = await send('/api/products/import', fd)
    if (!sent.ok) return sent.outcome
    if (sent.status !== 200) return failure(sent.body)
    const b = sent.body
    return { kind: 'preview', updated: Number(b.updated) || 0, created: Number(b.created) || 0, errors: rows(b.errors), warnings: rows(b.warnings) } satisfies Outcome
  }

  async function importVoucher(f: File) {
    const fd = new FormData()
    fd.set('file', f)
    fd.set('type', kind)
    const sent = await send('/api/inventory-vouchers/import', fd)
    if (!sent.ok) return sent.outcome
    const b = sent.body
    if (sent.status === 200) return { kind: 'voucher', id: Number(b.id), lines: Number(b.lines) || 0 } satisfies Outcome
    if (Array.isArray(b.errors)) return { kind: 'rowErrors', errors: rows(b.errors) } satisfies Outcome
    return failure(b)
  }

  async function run(f: File, create = createMissing) {
    setFile(f)
    if (!/\.xlsx$/i.test(f.name)) {
      setOutcome({ kind: 'failure', message: 'Cần file .xlsx. Mở file trong Excel rồi lưu lại dạng .xlsx.' })
      return
    }
    if (f.size > MAX_BYTES) {
      setOutcome({ kind: 'failure', message: 'File quá 5MB. Chia nhỏ file rồi tải lên từng phần.' })
      return
    }
    setBusy('reading')
    setOutcome(null)
    try {
      setOutcome(kind === 'products' ? await preview(f, create) : await importVoucher(f))
    } finally {
      setBusy(null)
    }
  }

  async function apply() {
    if (!file || outcome?.kind !== 'preview') return
    const fd = new FormData()
    fd.set('file', file)
    if (createMissing) fd.set('createMissing', '1')
    setBusy('applying')
    try {
      const sent = await send('/api/products/import', fd)
      if (!sent.ok) return setOutcome(sent.outcome)
      if (sent.status !== 200) return setOutcome(failure(sent.body))
      const b = sent.body
      setOutcome({ kind: 'applied', updated: Number(b.updated) || 0, created: Number(b.created) || 0, errors: rows(b.errors), warnings: rows(b.warnings) })
    } finally {
      setBusy(null)
    }
  }

  function dismiss() {
    setOutcome(null)
    setFile(null)
    inputRef.current?.focus()
  }

  const voucherType = kind === 'products' ? null : kind
  const announce = busy === 'reading' ? `Đang đọc ${file?.name ?? 'file'}` : busy === 'applying' ? 'Đang áp dụng' : outcome ? summaryOf(outcome, VOUCHER_LABEL[kind]) : ''

  return (
    <>
      <section className={styles.card} aria-labelledby={headingId}>
        <div className={styles.cardHead}>
          <h2 id={headingId} className={styles.cardTitle}>
            {card.title}
          </h2>
          <p className={styles.cardDesc}>{card.desc}</p>
          <p className={styles.makes}>
            {voucherType ? (
              <>
                Tạo phiếu nháp <VoucherTypeChip type={voucherType} />
              </>
            ) : (
              'Xem trước, bấm Áp dụng mới ghi'
            )}
          </p>
        </div>
        <ol className={styles.steps}>
          <li>
            <span className={styles.n} aria-hidden="true">
              1
            </span>
            <div>
              <span className={styles.st}>{card.download.step}</span>
              {/* Liên kết thường (không phải next/link): đây là file tải về, không phải trang. */}
              <a className={styles.dl} href={card.download.href} download={card.download.file}>
                <DownloadSimple aria-hidden="true" className={styles.dlIcon} />
                {card.download.label}
              </a>
            </div>
          </li>
          <li>
            <span className={styles.n} aria-hidden="true">
              2
            </span>
            <div>
              <span className={styles.st}>{card.edit.step}</span>
              <small className={styles.hint}>{card.edit.hint}</small>
            </div>
          </li>
          <li>
            <span className={styles.n} aria-hidden="true">
              3
            </span>
            <div>
              <span className={styles.st}>{card.upload}</span>
              <DropZone
                label={`Chọn file Excel: ${card.title}`}
                busyText={busy === 'reading' ? `Đang đọc ${file?.name ?? 'file'}…` : busy === 'applying' ? 'Đang áp dụng…' : null}
                fileName={file?.name ?? null}
                onFile={(f) => void run(f)}
                inputRef={inputRef}
              />
              {kind === 'products' && (
                <label className={styles.opt} htmlFor={optId}>
                  <input
                    id={optId}
                    type="checkbox"
                    checked={createMissing}
                    disabled={busy !== null}
                    onChange={(e) => {
                      const next = e.target.checked
                      setCreateMissing(next)
                      // Kết quả xem trước tính theo lựa chọn cũ: xem trước lại cùng file.
                      if (file && outcome?.kind === 'preview') void run(file, next)
                    }}
                  />
                  Tạo mới nếu chưa có
                </label>
              )}
            </div>
          </li>
        </ol>
        {kind === 'products' && (
          <div className={styles.cardNote}>
            <Notice tone="info">Cột Tồn chỉ để xem. Đổi tồn bằng phiếu kiểm kê.</Notice>
          </div>
        )}
        <p className={styles.sr} aria-live="polite">
          {announce}
        </p>
      </section>
      {outcome && (
        <ResultPanel
          title={card.title}
          voucherLabel={VOUCHER_LABEL[kind]}
          fileName={file?.name ?? null}
          outcome={outcome}
          applying={busy === 'applying'}
          onApply={() => void apply()}
          onDismiss={dismiss}
        />
      )}
    </>
  )
}
