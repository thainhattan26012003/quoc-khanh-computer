'use client'

import { useDocumentInfo, useFormFields, useFormModified } from '@payloadcms/ui'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'

type Status = 'draft' | 'posted' | 'cancelled'
const STATUSES: readonly string[] = ['draft', 'posted', 'cancelled']

/** The API answers `{ error }` (several problems joined by "; "); shown as-is. */
async function call(path: string, body?: unknown): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/inventory-vouchers/${path}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    })
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
    if (!res.ok) return { ok: false, error: typeof data.error === 'string' ? data.error : 'Thao tác không thành công' }
    return { ok: true, data }
  } catch {
    return { ok: false, error: 'Mất kết nối, thử lại sau' }
  }
}

export function VoucherActions() {
  const { id } = useDocumentInfo()
  const status = useFormFields(([f]) => f.status?.initialValue) as string | undefined
  const cancelReason = useFormFields(([f]) => f.cancelReason?.initialValue) as string | undefined
  const modified = useFormModified()
  const router = useRouter()
  // The voucher state an action is running for. A successful action leaves it set, so the buttons stay disabled
  // until the page shows the result (status or voucher changes): a second click cannot post twice or copy twice.
  const [busyFor, setBusyFor] = useState<string | null>(null)
  const busy = busyFor !== null && busyFor === `${String(id)}:${String(status)}`
  const [error, setError] = useState<string | null>(null)
  const [dialogError, setDialogError] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)

  if (!id || !status || !STATUSES.includes(status)) return null
  const state = status as Status

  async function run(path: string, body: unknown, done: (data: Record<string, unknown>) => void, fail: (message: string | null) => void = setError) {
    setBusyFor(`${String(id)}:${String(status)}`)
    fail(null)
    const r = await call(`${id}/${path}`, body)
    if (!r.ok) {
      setBusyFor(null)
      fail(r.error)
      return
    }
    done(r.data)
  }

  const onPost = () => run('post', undefined, () => router.refresh())
  const onCopy = () => run('copy', undefined, (d) => router.push(`/admin/collections/inventory-vouchers/${String(d.id)}`))
  const onCancel = () => {
    if (!reason.trim()) {
      setDialogError('Cần lý do hủy phiếu')
      return
    }
    void run(
      'cancel',
      { reason: reason.trim() },
      () => {
        dialog.current?.close()
        setReason('')
        router.refresh()
      },
      setDialogError,
    )
  }

  const btn = { padding: '10px 18px', borderRadius: 6, border: '1px solid var(--theme-elevation-250)', fontWeight: 600, fontSize: 15, cursor: busy ? 'wait' : 'pointer', minHeight: 44, background: 'transparent', color: 'inherit', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box' } as const
  const danger = { ...btn, color: '#b91c1c', borderColor: '#b91c1c' }
  const primary = { ...btn, background: 'var(--theme-success-500, #16a34a)', borderColor: 'transparent', color: '#fff' }

  return (
    <div style={{ margin: '0 0 24px', display: 'grid', gap: 12, minWidth: 0 }}>
      {state === 'cancelled' && (
        <p style={{ margin: 0, color: '#b91c1c', overflowWrap: 'anywhere' }}>Đã hủy: {cancelReason}</p>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
        {state === 'draft' && (
          <>
            <button type="button" disabled={busy || modified} onClick={onPost} style={modified ? { ...primary, opacity: 0.5, cursor: 'not-allowed' } : primary}>
              Ghi sổ
            </button>
            {modified && <span style={{ alignSelf: 'center', fontSize: 14 }}>Lưu phiếu trước khi ghi sổ</span>}
          </>
        )}
        {/* A draft prints with the NHÁP mark (a stocktake shows its difference against live stock): the preview before posting. */}
        <a href={`/nhanh/in/phieu/${id}`} target="_blank" rel="noopener noreferrer" style={btn}>
          In phiếu
        </a>
        {state !== 'draft' && (
          <button type="button" disabled={busy} onClick={onCopy} style={btn}>
            Chép thành phiếu mới
          </button>
        )}
        {state === 'posted' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setDialogError(null)
              dialog.current?.showModal()
            }}
            style={danger}
          >
            Hủy phiếu
          </button>
        )}
      </div>

      {error && (
        <p role="alert" style={{ color: '#b91c1c', margin: 0, overflowWrap: 'anywhere' }}>
          {error}
        </p>
      )}

      <dialog ref={dialog} aria-labelledby="voucher-cancel-title" style={{ borderRadius: 10, padding: 20, width: 'min(360px, calc(100vw - 32px))', color: 'inherit', background: 'var(--theme-bg)', border: '1px solid var(--theme-elevation-200)' }}>
        <h3 id="voucher-cancel-title" style={{ marginTop: 0 }}>
          Hủy phiếu này?
        </h3>
        <p>Phiếu chuyển sang Đã hủy, số tồn và giá vốn được tính lại. Không thể hoàn tác.</p>
        <label style={{ display: 'grid', gap: 4, fontSize: 14 }}>
          Lý do hủy
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            required
            style={{ padding: 10, borderRadius: 6, border: '1px solid var(--theme-elevation-250)', background: 'var(--theme-input-bg)', color: 'inherit', font: 'inherit' }}
          />
        </label>
        {dialogError && (
          <p role="alert" style={{ color: '#b91c1c', overflowWrap: 'anywhere' }}>
            {dialogError}
          </p>
        )}
        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button type="button" onClick={() => dialog.current?.close()} style={btn}>
            Giữ phiếu
          </button>
          <button type="button" disabled={busy} onClick={onCancel} style={{ ...btn, background: '#b91c1c', borderColor: '#b91c1c', color: '#fff' }}>
            Xác nhận hủy
          </button>
        </div>
      </dialog>
    </div>
  )
}
