'use client'

import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/staff/ui/Button'
import { Dialog } from '@/components/staff/ui/Dialog'
import { dmy, money, qty, signedQty } from '@/components/staff/ui/fmt'
import { Notice } from '@/components/staff/ui/Notice'
import { Skeleton } from '@/components/staff/ui/Skeleton'
import type { VoucherType } from '@/lib/inventory/voucherTypes'
import type { VoucherPreview } from '@/lib/staff/voucherPreview'

import { errorText, voucherTitle } from './editorState'
import styles from './VoucherEditor.module.css'

const SHOWN = 200

/** Câu tóm tắt tác động: "Tồn tăng 24 chiếc ở 12 mã. Giá trị tồn tăng 17.259.259₫." */
export function impactText(type: VoucherType, t: VoucherPreview['totals']): string {
  const n = qty(t.products)
  const parts: string[] = []
  if (t.qtyIn && t.qtyOut) parts.push(`Tồn tăng ${qty(t.qtyIn)} chiếc, giảm ${qty(t.qtyOut)} chiếc ở ${n} mã.`)
  else if (t.qtyIn) parts.push(`Tồn tăng ${qty(t.qtyIn)} chiếc ở ${n} mã.`)
  else if (t.qtyOut) parts.push(`Tồn giảm ${qty(t.qtyOut)} chiếc ở ${n} mã.`)
  else parts.push(`Tồn không đổi ở ${n} mã.`)
  if (t.valueChange == null) {
    if (type === 'customer_return') parts.push('Giá trị tồn tính theo giá vốn lúc bán của đơn gốc khi ghi sổ.')
  } else if (t.valueChange > 0) parts.push(`Giá trị tồn tăng ${money(t.valueChange)}.`)
  else if (t.valueChange < 0) parts.push(`Giá trị tồn giảm ${money(-t.valueChange)}.`)
  else parts.push('Giá trị tồn không đổi.')
  return parts.join(' ')
}

/**
 * Hộp thoại xác nhận ghi sổ: gọi xem trước (`/api/staff/vouchers/:id/preview`). Có vấn đề thì liệt kê và không cho
 * ghi; không thì tóm tắt tác động. "Ghi sổ" chỉ gửi một yêu cầu `/post` dù bấm nhiều lần.
 */
export function PostDialog({
  open,
  onClose,
  id,
  type,
  docDate,
  warnings,
  onPosted,
}: {
  open: boolean
  onClose: () => void
  id: number
  type: VoucherType
  docDate: string
  warnings: string[]
  onPosted: (code: string) => void
}) {
  const [preview, setPreview] = useState<VoucherPreview | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const posting = useRef(false)

  // Mỗi lần mở là một lần dựng mới (cha đổi `key`), nên chỉ cần gọi xem trước khi mở.
  useEffect(() => {
    if (!open) return
    let live = true
    fetch(`/api/staff/vouchers/${id}/preview`, { credentials: 'include', cache: 'no-store' })
      .then(async (res) => {
        const body = await res.json().catch(() => null)
        if (!live) return
        if (res.ok) setPreview(body as VoucherPreview)
        else setLoadError(errorText(body, 'Không xem trước được phiếu. Thử lại sau.'))
      })
      .catch(() => live && setLoadError('Mất kết nối, chưa xem trước được. Thử lại sau.'))
    return () => {
      live = false
    }
  }, [open, id])

  const confirm = async () => {
    if (posting.current) return
    posting.current = true
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/inventory-vouchers/${id}/post`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      const body = (await res.json().catch(() => null)) as { code?: string } | null
      if (res.ok && body?.code) {
        onPosted(body.code)
        return // nút vẫn khóa cho tới khi trang hiện phiếu đã ghi sổ
      }
      if (res.ok) {
        // Server nhận nhưng thân trả về thiếu số phiếu: hỏi lại trạng thái thật của phiếu.
        const again = await fetch(`/api/inventory-vouchers/${id}?depth=0&select[status]=true&select[code]=true`, { credentials: 'include', cache: 'no-store' })
        const v = (await again.json().catch(() => null)) as { status?: string; code?: string | null } | null
        if (again.ok && v?.status === 'posted') {
          onPosted(v.code ?? '')
          return
        }
      }
      setError(errorText(body, 'Ghi sổ không thành công. Thử lại sau.'))
    } catch {
      // Yêu cầu có thể đã tới server: không khẳng định là chưa ghi sổ.
      setError('Mất kết nối, chưa rõ kết quả. Tải lại trang để kiểm tra phiếu đã ghi sổ chưa.')
    }
    posting.current = false
    setBusy(false)
  }

  const blocked = !preview || preview.problems.length > 0

  return (
    <Dialog
      open={open}
      onClose={() => !busy && onClose()}
      title={`Ghi sổ ${voucherTitle(type).toLowerCase()}?`}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Để sau
          </Button>
          <Button variant="primary" busy={busy} disabled={blocked} onClick={confirm}>
            Ghi sổ
          </Button>
        </>
      }
    >
      {!preview && !loadError && <Skeleton rows={4} />}
      {loadError && <Notice tone="danger">{loadError}</Notice>}
      {preview && preview.problems.length > 0 && (
        <Notice tone="danger" title="Chưa ghi sổ được">
          <ul className={styles.problems}>
            {preview.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </Notice>
      )}
      {preview && preview.problems.length === 0 && (
        <>
          <p className={styles.impact}>{impactText(type, preview.totals)}</p>
          {preview.backdated && <Notice tone="warn">{`Phiếu lùi ngày ${dmy(docDate)}: giá vốn các lần xuất sau ngày này sẽ được tính lại.`}</Notice>}
          {warnings.map((w) => (
            <Notice key={w} tone="warn">
              {w}
            </Notice>
          ))}
          <div className={styles.miniWrap} role="region" aria-label="Tồn trước và sau khi ghi sổ" tabIndex={0}>
            <table className={styles.mini}>
              <caption className={styles.sr}>Tồn trước và sau khi ghi sổ</caption>
              <thead>
                <tr>
                  <th scope="col">SKU</th>
                  <th scope="col" className={styles.r}>
                    Tồn trước
                  </th>
                  <th scope="col" className={styles.r}>
                    Đổi
                  </th>
                  <th scope="col" className={styles.r}>
                    Tồn sau
                  </th>
                </tr>
              </thead>
              <tbody>
                {preview.lines.slice(0, SHOWN).map((l, i) => (
                  <tr key={`${l.productId}-${i}`}>
                    <td className={styles.mono}>{l.sku}</td>
                    <td className={styles.r}>{qty(l.before)}</td>
                    <td className={`${styles.r} ${l.change > 0 ? styles.pos : l.change < 0 ? styles.neg : ''}`}>{signedQty(l.change)}</td>
                    <td className={styles.r}>{qty(l.after)}</td>
                  </tr>
                ))}
                {preview.lines.length > SHOWN && (
                  <tr>
                    <td colSpan={4} className={styles.muted}>
                      … và {qty(preview.lines.length - SHOWN)} mã khác
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className={styles.small}>Sau khi ghi sổ, phiếu không sửa được nữa. Muốn đổi thì hủy phiếu rồi lập lại.</p>
        </>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
    </Dialog>
  )
}
