'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'

import { Button } from '@/components/staff/ui/Button'
import { EmptyState } from '@/components/staff/ui/EmptyState'
import { dmyHm } from '@/components/staff/ui/fmt'
import { Notice } from '@/components/staff/ui/Notice'
import { Skeleton } from '@/components/staff/ui/Skeleton'
import { StatusBadge } from '@/components/staff/ui/StatusBadge'
import { reasonLabel } from '@/lib/inbox/copy'
import type { InboxThread } from '@/lib/inbox/staffRead'

import styles from './Inbox.module.css'
import { ATTACHMENT_TEXT, CHANNEL_LABEL, NO_NAME, SENDER_LABEL, STATUS_BADGE } from './labels'
import { ReplyBox } from './ReplyBox'

const POLL_MS = 10_000

type Action = 'to_bot' | 'take_over' | 'done'
type Loaded = { thread: InboxThread; at: number }

/** Nút đổi trạng thái. Nút không đổi gì so với trạng thái hiện tại thì ẩn (xem `shownActions`). */
const ACTIONS: { action: Action; label: string }[] = [
  { action: 'take_over', label: 'Tôi trả lời' },
  { action: 'to_bot', label: 'Giao lại cho bot' },
  { action: 'done', label: 'Xong' },
]

/** "Giao lại cho bot" còn có ích khi trạng thái đã là Bot mà bot đang tạm dừng (bố vừa trả lời): nó bỏ tạm dừng. */
function shownActions(t: InboxThread, paused: boolean): typeof ACTIONS {
  return ACTIONS.filter(({ action }) =>
    action === 'take_over' ? t.status !== 'waiting' : action === 'done' ? t.status !== 'done' : t.status !== 'bot' || paused,
  )
}

/**
 * Luồng tin của một hội thoại (client): tải `GET /api/staff/inbox/:id`, tải lại mỗi 10 giây khi tab đang hiện và khi tab
 * hiện lại. Tin khách bên trái; tin bot, tin trả lời từ Hộp thư và từ app Meta bên phải. Đổi trạng thái hay gửi xong thì
 * tải lại ngay luồng tin và dựng lại danh sách (router.refresh). Dùng `key={id}`: đổi hội thoại là dựng mới.
 */
export function ThreadPanel({ id }: { id: number }) {
  const router = useRouter()
  const headingId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [state, setState] = useState<'loading' | 'ok' | 'missing' | 'failed'>('loading')
  const [busy, setBusy] = useState<Action | null>(null)
  const [actionFailed, setActionFailed] = useState(false)
  // Tăng lên để tải lại ngay (sau khi gửi hay đổi trạng thái): effect dưới chạy lại từ đầu.
  const [tick, setTick] = useState(0)

  useEffect(() => {
    // Phản hồi về sau khi effect đã dọn (đổi lượt tải, rời trang) thì bỏ: lần tải định kỳ cũ không đè lần tải mới.
    let alive = true
    const load = async () => {
      try {
        const res = await fetch(`/api/staff/inbox/${id}`, { credentials: 'same-origin', cache: 'no-store' })
        if (res.status === 404) {
          if (alive) setState('missing')
          return
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const thread = (await res.json()) as InboxThread
        if (!alive) return
        setLoaded({ thread, at: Date.now() })
        setState('ok')
      } catch {
        // Mất mạng hay lỗi máy chủ: giữ luồng tin đang hiện, lượt sau thử lại.
        if (alive) setState((s) => (s === 'ok' ? s : 'failed'))
      }
    }
    void load()
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, POLL_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [id, tick])

  /** Tải lại luồng tin và dựng lại danh sách bên trái (trạng thái, tin cuối). */
  const afterChange = useCallback(() => {
    setTick((t) => t + 1)
    router.refresh()
  }, [router])

  const act = async (action: Action) => {
    setBusy(action)
    setActionFailed(false)
    try {
      const res = await fetch(`/api/staff/inbox/${id}/status`, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      if (!res.ok) setActionFailed(true)
    } catch {
      setActionFailed(true)
    }
    setBusy(null)
    afterChange()
    // Nút vừa bấm biến mất khi trạng thái đổi (xem shownActions): đưa tiêu điểm về tên khách thay vì rơi xuống <body>.
    heading.current?.focus()
  }

  if (state === 'missing') {
    return (
      <div className={styles.panel}>
        <EmptyState title="Không tìm thấy hội thoại." body="Chọn một hội thoại khác trong danh sách." />
      </div>
    )
  }
  if (!loaded) {
    return (
      <div className={styles.panel}>
        {state === 'failed' ? (
          <Notice tone="danger">Không tải được hội thoại. Kiểm tra mạng, trang tự thử lại sau ít giây.</Notice>
        ) : (
          <Skeleton rows={6} />
        )}
      </div>
    )
  }

  const { thread, at } = loaded
  const badge = STATUS_BADGE[thread.status]
  const pausedUntil = thread.botPausedUntil && Date.parse(thread.botPausedUntil) > at ? thread.botPausedUntil : null
  return (
    <section className={styles.panel} aria-labelledby={headingId}>
      <header className={styles.threadHead}>
        <div className={styles.who}>
          <h2 ref={heading} id={headingId} className={styles.threadName} tabIndex={-1}>
            {thread.customerName ?? NO_NAME}
          </h2>
          <p className={styles.threadMeta}>
            <span>{CHANNEL_LABEL[thread.channel]}</span>
            <span data-testid="thread-status">
              <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
            </span>
          </p>
        </div>
        <div className={styles.actions}>
          {shownActions(thread, pausedUntil !== null).map(({ action, label }) => (
            <Button key={action} busy={busy === action} disabled={busy !== null && busy !== action} onClick={() => void act(action)}>
              {label}
            </Button>
          ))}
        </div>
      </header>
      {(thread.handoffReason || pausedUntil) && (
        <div className={styles.notes}>
          {thread.handoffReason && <p>Bot chuyển vì: {reasonLabel(thread.handoffReason)}</p>}
          {pausedUntil && <p>Bot tạm dừng tới {dmyHm(pausedUntil)}</p>}
        </div>
      )}
      {actionFailed && <Notice tone="danger">Đổi trạng thái không được, thử lại sau.</Notice>}
      {thread.channel === 'comment' && thread.post && <PostBlock post={thread.post} />}
      <Messages thread={thread} />
      {(thread.channel === 'messenger' || thread.channel === 'comment') && (
        <ReplyBox id={id} channel={thread.channel} reply={thread.reply} onSent={afterChange} />
      )}
      {thread.channel === 'web' && (
        <p className={styles.note}>Chat web chỉ có bot trả lời. Khách cần người thì được nhắc nhắn Zalo cửa hàng.</p>
      )}
    </section>
  )
}

const POST_PREVIEW = 200

/** Bài đăng mà khách bình luận: nội dung cắt 200 ký tự, link mở bài trên Facebook ở thẻ mới. */
function PostBlock({ post }: { post: NonNullable<InboxThread['post']> }) {
  const content = post.content && post.content.length > POST_PREVIEW ? `${post.content.slice(0, POST_PREVIEW)}…` : post.content
  return (
    <div className={styles.post}>
      <p className={styles.postLabel}>Bài đăng</p>
      {content && <p className={styles.postText}>{content}</p>}
      {post.permalink && (
        <a href={post.permalink} target="_blank" rel="noopener noreferrer" className={styles.postLink}>
          Mở bài trên Facebook
        </a>
      )}
    </div>
  )
}

/** Khung tin cuộn riêng, mở ra ở tin mới nhất; có tin mới thì cuộn xuống tin đó. */
function Messages({ thread }: { thread: InboxThread }) {
  const scroller = useRef<HTMLDivElement>(null)
  const lastId = thread.messages.at(-1)?.id
  useLayoutEffect(() => {
    const el = scroller.current
    if (el) el.scrollTop = el.scrollHeight
  }, [lastId])

  return (
    // Khung cuộn được: tabIndex để cuộn bằng bàn phím (axe scrollable-region-focusable).
    <div ref={scroller} className={styles.scroller} role="region" aria-label="Tin nhắn" tabIndex={0}>
      {thread.messages.length === 0 ? (
        <p className={styles.note}>Chưa có tin nào.</p>
      ) : (
        <ol className={styles.messages}>
          {thread.messages.map((m) => (
            <li key={m.id} className={`${styles.msg} ${m.sender === 'customer' ? styles.in : styles.out}`}>
              <p className={styles.msgMeta}>
                <span className={styles.sender}>{SENDER_LABEL[m.sender]}</span>
                {m.isPrivate ? ' · nhắn riêng' : ''} · <time dateTime={m.sentAt}>{dmyHm(m.sentAt)}</time>
              </p>
              <p className={styles.bubble}>
                {m.text}
                {(m.hasAttachment || !m.text) && (
                  <span className={styles.attach}>{m.hasAttachment ? ATTACHMENT_TEXT : '(không có chữ)'}</span>
                )}
              </p>
              {m.sending ? (
                <p className={styles.sending}>Đang gửi</p>
              ) : m.usedElsewhere ? (
                <p className={styles.sending}>Không gửi: bình luận này đã được nhắn riêng ở nơi khác</p>
              ) : m.error ? (
                <Notice tone="danger">Gửi lỗi</Notice>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
