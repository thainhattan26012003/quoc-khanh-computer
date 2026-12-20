'use client'

import { Check, Copy } from '@phosphor-icons/react/dist/ssr'
import { useEffect, useId, useRef, useState } from 'react'

import { Button, DataTable, Notice, type Column } from '@/components/staff/ui'

import styles from '../Excel.module.css'

export type RowMsg = { row: number; message: string }

/** Kết quả của một lần tải file lên ở một thẻ. */
export type Outcome =
  /** Sản phẩm, bước xem trước (`dryRun`): chưa ghi gì. */
  | { kind: 'preview'; updated: number; created: number; errors: RowMsg[]; warnings: RowMsg[] }
  /** Sản phẩm, đã bấm Áp dụng. */
  | { kind: 'applied'; updated: number; created: number; errors: RowMsg[]; warnings: RowMsg[] }
  /** Tồn đầu kỳ / Kiểm kê: đã tạo phiếu nháp. */
  | { kind: 'voucher'; id: number; lines: number }
  /** Tồn đầu kỳ / Kiểm kê: file có lỗi, chưa tạo phiếu. */
  | { kind: 'rowErrors'; errors: RowMsg[] }
  /** Không đọc được file, mất mạng, hết phiên… */
  | { kind: 'failure'; message: string }

/** Câu tóm tắt cho vùng thông báo (trình đọc màn hình) và cho chữ trên màn hình. */
export function summaryOf(o: Outcome, voucherLabel: string): string {
  switch (o.kind) {
    case 'preview':
      return `Sẽ cập nhật ${o.updated} mã, tạo mới ${o.created} mã${o.errors.length ? `, ${o.errors.length} dòng lỗi` : ''}`
    case 'applied':
      return `Đã cập nhật ${o.updated} mã, tạo mới ${o.created} mã.`
    case 'voucher':
      return `Đã tạo phiếu nháp ${voucherLabel}, ${o.lines} dòng.`
    case 'rowErrors':
      return `Chưa tạo phiếu. Sửa ${o.errors.length} lỗi trong file rồi tải lên lại.`
    case 'failure':
      return o.message
  }
}

type Indexed = RowMsg & { i: number }
const indexed = (rows: RowMsg[]): Indexed[] => rows.map((r, i) => ({ ...r, i }))
const columns = (header: string): Column<Indexed>[] => [
  { key: 'row', header: 'Dòng', align: 'right', width: '88px', cell: (r) => r.row },
  { key: 'message', header, cell: (r) => r.message },
]

function RowTable({ title, header, rows, copy }: { title: string; header: string; rows: RowMsg[]; copy?: boolean }) {
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null)
  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(null), 2000)
    return () => clearTimeout(t)
  }, [copied])

  async function copyAll() {
    try {
      await navigator.clipboard.writeText(rows.map((r) => `Dòng ${r.row}: ${r.message}`).join('\n'))
      setCopied('ok')
    } catch {
      setCopied('fail')
    }
  }

  return (
    <>
      <div className={styles.rsub}>
        <h3 className={styles.rsubTitle}>{title}</h3>
        {copy && (
          <Button onClick={copyAll} icon={copied === 'ok' ? <Check /> : <Copy />} className={styles.smallBtn}>
            {copied === 'ok' ? 'Đã chép' : copied === 'fail' ? 'Không chép được' : 'Chép danh sách lỗi'}
          </Button>
        )}
      </div>
      <DataTable caption={title} columns={columns(header)} rows={indexed(rows)} rowKey={(r) => r.i} empty={null} />
    </>
  )
}

/**
 * Khối kết quả của một thẻ. Ở màn rộng nằm dưới cả ba thẻ (CSS `order`), khi xếp một cột thì ngay dưới thẻ của nó.
 * Lỗi và cảnh báo theo dòng là bảng (Dòng, Lỗi); lỗi có nút "Chép danh sách lỗi".
 */
export function ResultPanel({
  title,
  voucherLabel,
  fileName,
  outcome,
  applying,
  onApply,
  onDismiss,
}: {
  title: string
  /** Tên loại phiếu trong câu "Đã tạo phiếu nháp …" (thẻ Tồn đầu kỳ / Kiểm kê). */
  voucherLabel: string
  fileName: string | null
  outcome: Outcome
  applying: boolean
  onApply: () => void
  onDismiss: () => void
}) {
  const headingId = useId()
  const headingRef = useRef<HTMLHeadingElement>(null)
  // Nút Áp dụng biến mất sau khi áp dụng: đưa tiêu điểm về tiêu đề khối để bàn phím không rơi về đầu trang.
  useEffect(() => {
    if (outcome.kind === 'applied') headingRef.current?.focus()
  }, [outcome.kind])

  const summary = summaryOf(outcome, voucherLabel)
  const errors = outcome.kind === 'preview' || outcome.kind === 'applied' || outcome.kind === 'rowErrors' ? outcome.errors : []
  const warnings = outcome.kind === 'preview' || outcome.kind === 'applied' ? outcome.warnings : []

  return (
    <section className={styles.result} aria-labelledby={headingId}>
      <div className={styles.resultHead}>
        <h2 id={headingId} ref={headingRef} tabIndex={-1} className={styles.resultTitle}>
          Kết quả · {title}
          {fileName && <small className={styles.resultFile}>{fileName}</small>}
        </h2>
      </div>
      <div className={styles.rbody}>
        {outcome.kind === 'preview' && (
          <>
            <p className={styles.sum}>
              Sẽ cập nhật <b>{outcome.updated}</b> mã, tạo mới <b>{outcome.created}</b> mã
              {errors.length > 0 && <span className={styles.bad}>, {errors.length} dòng lỗi</span>}
            </p>
            <p className={styles.rnote}>
              {outcome.updated + outcome.created === 0
                ? 'Không có dòng nào để áp dụng. Sửa lỗi trong file rồi tải lên lại.'
                : errors.length
                  ? 'Chưa ghi gì vào cửa hàng. Bấm Áp dụng để lưu; dòng lỗi được bỏ qua.'
                  : 'Chưa ghi gì vào cửa hàng. Bấm Áp dụng để lưu.'}
            </p>
            <div className={styles.ractions}>
              <Button variant="primary" onClick={onApply} busy={applying} disabled={outcome.updated + outcome.created === 0}>
                Áp dụng
              </Button>
              <Button variant="ghost" onClick={onDismiss} disabled={applying}>
                Bỏ
              </Button>
            </div>
          </>
        )}
        {outcome.kind === 'applied' && (
          <Notice tone="ok" action={<Button variant="ghost" onClick={onDismiss}>Đóng</Button>}>
            <b>{summary}</b>
            {errors.length > 0 && ` ${errors.length} dòng lỗi được bỏ qua.`}
          </Notice>
        )}
        {outcome.kind === 'voucher' && (
          <>
            <Notice tone="ok">
              <b>{summary}</b> Kiểm lại trên phiếu rồi bấm Ghi sổ.
            </Notice>
            <div className={styles.ractions}>
              <Button href={`/admin/kho/phieu/${outcome.id}`}>Mở phiếu nháp</Button>
              <Button variant="ghost" onClick={onDismiss}>
                Đóng
              </Button>
            </div>
          </>
        )}
        {outcome.kind === 'rowErrors' && (
          <Notice tone="danger" title="Chưa tạo phiếu.">
            Sửa {errors.length} lỗi trong file rồi tải lên lại.
          </Notice>
        )}
        {outcome.kind === 'failure' && (
          <Notice tone="danger" action={<Button variant="ghost" onClick={onDismiss}>Đóng</Button>}>
            {outcome.message}
          </Notice>
        )}
      </div>
      {errors.length > 0 && <RowTable title={`${errors.length} dòng lỗi`} header="Lỗi" rows={errors} copy />}
      {warnings.length > 0 && <RowTable title={`${warnings.length} cảnh báo`} header="Cảnh báo" rows={warnings} />}
    </section>
  )
}
