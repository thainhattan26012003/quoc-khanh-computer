'use client'

import { useId, useRef, useState } from 'react'

import { Button } from '@/components/staff/ui/Button'
import { Dialog } from '@/components/staff/ui/Dialog'

import { errorText } from './editorState'
import styles from './VoucherEditor.module.css'

/** Hủy phiếu đã ghi sổ: bắt nhập lý do; "Xác nhận hủy" màu đỏ, nút kia là "Giữ phiếu". */
export function CancelDialog({ open, onClose, id, code, onCancelled }: { open: boolean; onClose: () => void; id: number; code: string | null; onCancelled: () => void }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const running = useRef(false)
  const fieldId = useId()

  const close = () => {
    if (busy) return
    setError(null)
    onClose()
  }

  const confirm = async () => {
    if (running.current) return
    if (!reason.trim()) {
      setError('Cần lý do hủy phiếu')
      return
    }
    running.current = true
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/inventory-vouchers/${id}/cancel`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reason.trim() }),
      })
      const body = await res.json().catch(() => null)
      if (res.ok) {
        setReason('')
        onCancelled()
        return
      }
      setError(errorText(body, 'Hủy phiếu không thành công. Thử lại sau.'))
    } catch {
      setError('Mất kết nối, chưa rõ kết quả. Tải lại trang để kiểm tra phiếu đã hủy chưa.')
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      tone="danger"
      title={code ? `Hủy phiếu ${code}?` : 'Hủy phiếu này?'}
      footer={
        <>
          <Button onClick={close} disabled={busy}>
            Giữ phiếu
          </Button>
          <Button variant="danger" busy={busy} onClick={confirm}>
            Xác nhận hủy
          </Button>
        </>
      }
    >
      <p className={styles.small}>Tồn và giá vốn của các mã trên phiếu sẽ trở về như trước khi ghi sổ. Dòng sổ kho vẫn giữ lại, đánh dấu đã hủy. Không hoàn tác được.</p>
      <label className={styles.dlgField} htmlFor={fieldId}>
        Lý do hủy
      </label>
      <textarea
        id={fieldId}
        className={styles.textarea}
        rows={3}
        placeholder="Ví dụ: Nhập sai đơn giá theo hóa đơn"
        aria-invalid={error === 'Cần lý do hủy phiếu' || undefined}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
      {error && (
        <p className={styles.errText} role="alert">
          {error}
        </p>
      )}
    </Dialog>
  )
}

/** Xóa phiếu nháp đã lưu (`DELETE /api/inventory-vouchers/:id`): hỏi lại, "Xóa phiếu" màu đỏ, nút kia là "Giữ phiếu". */
export function DeleteDraftDialog({ open, onClose, id, onDeleted }: { open: boolean; onClose: () => void; id: number; onDeleted: () => void }) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const running = useRef(false)

  // Đóng rồi mở lại: không còn lời báo lỗi của lần trước.
  const close = () => {
    if (busy) return
    setError(null)
    onClose()
  }

  const confirm = async () => {
    if (running.current) return
    running.current = true
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/inventory-vouchers/${id}`, { method: 'DELETE', credentials: 'include' })
      const body = await res.json().catch(() => null)
      if (res.ok) {
        onDeleted()
        return // nút vẫn khóa cho tới khi rời trang
      }
      setError(errorText(body, 'Xóa phiếu không thành công. Thử lại sau.'))
    } catch {
      setError('Mất kết nối, chưa rõ kết quả. Tải lại trang để kiểm tra phiếu đã xóa chưa.')
    }
    running.current = false
    setBusy(false)
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      tone="danger"
      title="Xóa phiếu nháp này?"
      footer={
        <>
          <Button onClick={close} disabled={busy}>
            Giữ phiếu
          </Button>
          <Button variant="danger" busy={busy} onClick={confirm}>
            Xóa phiếu
          </Button>
        </>
      }
    >
      <p className={styles.small}>Không hoàn tác được. Phiếu nháp chưa ghi sổ nên tồn kho không đổi.</p>
      {error && (
        <p className={styles.errText} role="alert">
          {error}
        </p>
      )}
    </Dialog>
  )
}
