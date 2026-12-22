'use client'

import { useId, useRef, useState } from 'react'

import { Button } from '@/components/staff/ui/Button'
import { dmyHm } from '@/components/staff/ui/fmt'
import { Notice } from '@/components/staff/ui/Notice'
import type { InboxThread } from '@/lib/inbox/staffRead'

import styles from './Inbox.module.css'

/** Câu báo theo `error` của 409/502 (`POST /api/staff/inbox/:id/reply`). Mã khác, lỗi khác: `FAILED`. */
const ERROR_TEXT: Partial<Record<string, string>> = {
  outside_window: 'Đã quá thời gian Meta cho phép trả lời.',
  quota: 'Hết lượt gửi miễn phí của Zernio trong tháng.',
  temporary: 'Zernio đang lỗi, thử lại sau ít phút.',
  private_reply_used: 'Bình luận này đã được nhắn riêng rồi.',
}
const FAILED = 'Gửi không được, thử lại sau.'

type Kind = 'message' | 'public' | 'private'

/**
 * Ô trả lời của một hội thoại: Messenger có nút "Gửi", bình luận có hai nút "Trả lời công khai" và "Nhắn riêng". Mỗi lần bấm
 * gửi sinh một `clientKey` mới (server dùng làm khóa chống gửi trùng với Zernio). Messenger hết cửa sổ trả lời
 * (`reply.message.allowed` false) thì không có ô nhập, chỉ có câu hướng dẫn.
 * `onSent` chạy sau khi gửi được (tải lại luồng tin), và sau 409 (cửa sổ hay quyền nhắn riêng có thể vừa hết: tải lại để cập nhật).
 */
export function ReplyBox({ id, channel, reply, onSent }: { id: number; channel: 'messenger' | 'comment'; reply: InboxThread['reply']; onSent: () => void }) {
  const fieldId = useId()
  const hintId = useId()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState<Kind | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Chặn bấm đúp trước khi nút kịp khóa: mỗi lần bấm là một clientKey mới, nên hai lần bấm là hai tin.
  const inFlight = useRef(false)
  const mode = reply.message
  const comment = channel === 'comment'

  if (!comment && !mode.allowed) {
    return <Notice tone="info">Đã quá thời gian trả lời trên web. Hãy trả lời trong app Meta Business Suite.</Notice>
  }

  const send = async (kind: Kind) => {
    const body = text.trim()
    if (!body || inFlight.current) return
    inFlight.current = true
    setBusy(kind)
    setError(null)
    try {
      const res = await fetch(`/api/staff/inbox/${id}/reply`, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, text: body, clientKey: crypto.randomUUID() }),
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
      setBusy(null)
    }
  }

  return (
    <form
      className={styles.reply}
      onSubmit={(e) => {
        e.preventDefault()
        void send(comment ? 'public' : 'message')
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
            void send(comment ? 'public' : 'message')
          }
        }}
        rows={3}
        maxLength={2000}
        readOnly={busy !== null}
        placeholder="Nhập câu trả lời cho khách…"
        aria-describedby={comment ? (reply.privateComment ? undefined : hintId) : mode.endsAt ? hintId : undefined}
      />
      {error && <Notice tone="danger">{error}</Notice>}
      <div className={styles.replyBar}>
        {comment ? (
          !reply.privateComment && (
            <p id={hintId} className={styles.hint}>
              Đã nhắn riêng hoặc đã quá 7 ngày
            </p>
          )
        ) : (
          mode.endsAt && (
            <p id={hintId} className={styles.hint}>
              Còn trả lời được tới {dmyHm(mode.endsAt)}
            </p>
          )
        )}
        {comment ? (
          <div className={styles.send}>
            <Button
              type="button"
              busy={busy === 'private'}
              disabled={!reply.privateComment || !text.trim() || busy === 'public'}
              onClick={() => void send('private')}
            >
              Nhắn riêng
            </Button>{' '}
            <Button type="submit" variant="primary" busy={busy === 'public'} disabled={!reply.publicComment || !text.trim() || busy === 'private'}>
              Trả lời công khai
            </Button>
          </div>
        ) : (
          <Button type="submit" variant="primary" busy={busy === 'message'} disabled={!text.trim()} className={styles.send}>
            Gửi
          </Button>
        )}
      </div>
    </form>
  )
}
