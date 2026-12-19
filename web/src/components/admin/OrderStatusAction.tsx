'use client'

import { useDocumentInfo, useFormFields } from '@payloadcms/ui'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'

import { nextStatus, ORDER_STATUS_LABEL } from '@/lib/domain/orderStatus'
import type { OrderStatus } from '@/lib/domain/types'

const ORDER_STATUSES = ['new', 'confirmed', 'shipping', 'completed', 'cancelled']

async function readError(res: Response): Promise<string> {
  try {
    const body = await res.json()
    const first = body?.errors?.[0]
    const inner = first?.data?.errors?.[0]?.message
    return inner ?? first?.message ?? body?.message ?? 'Không cập nhật được đơn'
  } catch {
    return 'Không cập nhật được đơn'
  }
}

export function OrderStatusAction() {
  const { id } = useDocumentInfo()
  const status = useFormFields(([f]) => f.status?.initialValue) as string | undefined
  const address = useFormFields(([f]) => f.address?.initialValue) as string | undefined
  const code = useFormFields(([f]) => f.code?.initialValue) as string | undefined
  const confirmedAt = useFormFields(([f]) => f.confirmedAt?.initialValue) as string | undefined
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [askTracking, setAskTracking] = useState(false)
  const [tracking, setTracking] = useState('')
  const cancelDialog = useRef<HTMLDialogElement>(null)

  if (!id || !status || !ORDER_STATUSES.includes(status)) return null
  const next = nextStatus(status as OrderStatus)
  // The stock-issue slip exists once the order took stock: confirmed onwards, and a cancel after that (marked ĐÃ HỦY).
  const printable = Boolean(code) && (['confirmed', 'shipping', 'completed'].includes(status) || (status === 'cancelled' && Boolean(confirmedAt)))
  if (!next && !printable) return null

  async function patch(data: Record<string, unknown>) {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/orders/${id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      if (!res.ok) {
        setError(await readError(res))
        return false
      }
      setAskTracking(false)
      setTracking('')
      router.refresh()
      return true
    } catch {
      setError('Mất kết nối, thử lại sau')
      return false
    } finally {
      setBusy(false)
    }
  }

  function onNext() {
    if (next === 'shipping' && address) {
      setAskTracking(true)
      return
    }
    void patch({ status: next })
  }

  async function onCancel() {
    if (await patch({ status: 'cancelled' })) cancelDialog.current?.close()
  }

  const btn = { padding: '10px 18px', borderRadius: 6, border: 0, fontWeight: 600, fontSize: 15, cursor: busy ? 'wait' : 'pointer', minHeight: 44 } as const
  const link = { ...btn, cursor: 'pointer', background: 'transparent', color: 'inherit', border: '1px solid var(--theme-elevation-250)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', boxSizing: 'border-box' } as const

  return (
    <div style={{ margin: '0 0 24px', display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
        {next && (
          <button type="button" disabled={busy} onClick={onNext} style={{ ...btn, background: 'var(--theme-success-500, #16a34a)', color: '#fff' }}>
            Chuyển sang {ORDER_STATUS_LABEL[next]}
          </button>
        )}
        {printable && (
          <a href={`/nhanh/in/don/${encodeURIComponent(code as string)}`} target="_blank" rel="noopener noreferrer" style={link}>
            In phiếu xuất kho
          </a>
        )}
        {next && (
          <button
            type="button"
            disabled={busy}
            onClick={() => cancelDialog.current?.showModal()}
            style={{ ...btn, background: 'transparent', color: '#b91c1c', border: '1px solid #b91c1c', marginLeft: 'auto' }}
          >
            Hủy đơn
          </button>
        )}
      </div>

      {askTracking && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (tracking.trim()) void patch({ status: 'shipping', trackingCode: tracking.trim() })
          }}
          style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'end' }}
        >
          <label style={{ display: 'grid', gap: 4, fontSize: 14 }}>
            Mã vận đơn
            <input
              value={tracking}
              onChange={(e) => setTracking(e.target.value)}
              required
              autoFocus
              style={{ padding: 10, minHeight: 44, borderRadius: 6, border: '1px solid var(--theme-elevation-250)', background: 'var(--theme-input-bg)', color: 'inherit' }}
            />
          </label>
          <button type="submit" disabled={busy || !tracking.trim()} style={{ ...btn, background: 'var(--theme-success-500, #16a34a)', color: '#fff' }}>
            Xác nhận giao
          </button>
          <button type="button" disabled={busy} onClick={() => setAskTracking(false)} style={{ ...btn, background: 'transparent', color: 'inherit' }}>
            Bỏ qua
          </button>
        </form>
      )}

      {error && (
        <p role="alert" style={{ color: '#b91c1c', margin: 0 }}>
          {error}
        </p>
      )}

      <dialog ref={cancelDialog} aria-labelledby="cancel-title" style={{ borderRadius: 10, padding: 20, maxWidth: 360, color: 'inherit', background: 'var(--theme-bg)', border: '1px solid var(--theme-elevation-200)' }}>
        <h3 id="cancel-title" style={{ marginTop: 0 }}>
          Hủy đơn này?
        </h3>
        <p>Đơn sẽ chuyển sang Đã hủy và kho được hoàn lại nếu đơn đã chốt. Không thể hoàn tác.</p>
        {error && <p style={{ color: '#b91c1c' }}>{error}</p>}
        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <button type="button" onClick={() => cancelDialog.current?.close()} style={{ ...btn, background: 'transparent', color: 'inherit', border: '1px solid var(--theme-elevation-250)' }}>
            Giữ đơn
          </button>
          <button type="button" disabled={busy} onClick={onCancel} style={{ ...btn, background: '#b91c1c', color: '#fff' }}>
            Xác nhận hủy
          </button>
        </div>
      </dialog>
    </div>
  )
}
