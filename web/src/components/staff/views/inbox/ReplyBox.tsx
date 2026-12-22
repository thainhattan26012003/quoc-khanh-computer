'use client'

import { useId, useRef, useState } from 'react'

import { Button } from '@/components/staff/ui/Button'
import { dmyHm } from '@/components/staff/ui/fmt'
import { Notice } from '@/components/staff/ui/Notice'
import type { ReplyMode } from '@/lib/inbox/staffRead'

import styles from './Inbox.module.css'

/** Câu báo theo `error` của 409/502 (`POST /api/staff/inbox/:id/reply`). Mã khác, lỗi khác: `FAILED`. */
const ERROR_TEXT: Partial<Record<string, string>> = {
  outside_window: 'Đã quá thời gian Meta cho phép trả lời.',
  quota: 'Hết lượt gửi miễn phí của Zernio trong tháng.',
  temporary: 'Zernio đang lỗi, thử lại sau ít phút.',
}
const FAILED = 'Gửi không được, thử lại sau.'

/**
 * Ô trả lời Messenger của một hội thoại. Mỗi lần bấm "Gửi" sinh một `clientKey` mới (server dùng làm khóa chống gửi
 * trùng với Zernio). Hết cửa sổ trả lời (`mode.allowed` false) thì không có ô nhập, chỉ có câu hướng dẫn.
 * `onSent` chạy sau khi gửi được (tải lại luồng tin), và sau 409 (cửa sổ có thể vừa hết: tải lại để ẩn ô nhập).
 */
export function ReplyBox({ id, mode, onSent }: { id: number; mode: ReplyMode; onSent: () => void }) {
  const fieldId = useId()
  const hintId = useId()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Chặn bấm đúp trước khi nút kịp khóa: mỗi lần bấm là một clientKey mới, nên hai lần bấm là hai tin.
  const inFlight = useRef(false)

  if (!mode.allowed) {
    return <Notice tone="info">Đã quá thời gian trả lời trên web. Hãy trả lời trong app Meta Business Suite.</Notice>
  }

  const send = async () => {
    const body = text.trim()
    if (!body || inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/staff/inbox/${id}/reply`, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'message', text: body, clientKey: crypto.randomUUID() }),
      })
      if (res.ok) {
        setText('')
        onSent()
        return
      }
      const data = (await res.json().catch(() => null)) as { error?: unknown } | null
      const code = typeof data?.error === 'string' ? data.error : ''
      setError(res.status === 409 || res.status === 502 ? (ERROR_TEXT[code] ?? FAILED) : FAILED)
      if (res.status === 409) onSent()
    } catch {
      setError(FAILED)
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  return (
    <form
      className={styles.reply}
      onSubmit={(e) => {
        e.preventDefault()
        void send()
      }}
    >
      <label htmlFor={fieldId} className={styles.replyLabel}>
        Trả lời
      </label>
      <textarea
        id={fieldId}
        className={styles.replyInput}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          // Ctrl+Enter (⌘+Enter) gửi luôn; Enter thường xuống dòng.
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault()
            void send()
          }
        }}
        rows={3}
        maxLength={2000}
        readOnly={busy}
        placeholder="Nhập câu trả lời cho khách…"
        aria-describedby={mode.endsAt ? hintId : undefined}
      />
      {error && <Notice tone="danger">{error}</Notice>}
      <div className={styles.replyBar}>
        {mode.endsAt && (
          <p id={hintId} className={styles.hint}>
            Còn trả lời được tới {dmyHm(mode.endsAt)}
          </p>
        )}
        <Button type="submit" variant="primary" busy={busy} disabled={!text.trim()} className={styles.send}>
          Gửi
        </Button>
      </div>
    </form>
  )
}
