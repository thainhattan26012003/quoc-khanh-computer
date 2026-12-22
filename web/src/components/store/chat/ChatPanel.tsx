'use client'

import { ChatCircleDots, PaperPlaneRight, X } from '@phosphor-icons/react/dist/ssr'
import Link from 'next/link'
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'

import { WEB_AI_NOTICE, WEB_LIMIT_TEXT, WEB_WELCOME } from '@/lib/inbox/copy'
import type { WebChatResult } from '@/lib/inbox/webChat'

import { useZalo, ZaloFallback } from '../ZaloButton'
import styles from './Chat.module.css'
import { splitSiteLinks } from './links'

const SESSION_KEY = 'qk-chat-session'
const MAX_CHARS = 500
// The server gives up on the bot after about 35 s; past this the request is stuck (dead connection): show the error.
const REPLY_TIMEOUT_MS = 45_000
const ERROR_TEXT = 'Gửi không được, anh/chị thử lại hoặc nhắn Zalo cửa hàng.'
const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? ''
// Below this width the panel is a modal sheet (Chat.module.css): following a link closes it so the page shows.
const SHEET_QUERY = '(max-width: 599px)'
// The format z.uuid() accepts on the server: a hand-edited key gets a fresh session instead of a 400 forever.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** `zalo`: the reply ends with the Zalo button; `zaloText` is what it copies (the shop's greeting when absent). */
type BotMessage = { from: 'bot'; text: string; zalo: boolean; zaloText?: string }
type NewMessage = { from: 'me'; text: string } | BotMessage
type Message = NewMessage & { id: number }

let pageSession: string | null = null

/** The chat session, kept across visits in localStorage; one per page view when storage is off. */
function sessionId(): string {
  try {
    const saved = localStorage.getItem(SESSION_KEY)
    if (saved && UUID.test(saved)) return saved
    const id = crypto.randomUUID()
    localStorage.setItem(SESSION_KEY, id)
    return id
  } catch {
    return (pageSession ??= crypto.randomUUID())
  }
}

async function ask(text: string): Promise<BotMessage> {
  const failed: BotMessage = { from: 'bot', text: ERROR_TEXT, zalo: true }
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session: sessionId(), text }),
      signal: AbortSignal.timeout(REPLY_TIMEOUT_MS),
    })
    if (res.status === 429) return { from: 'bot', text: WEB_LIMIT_TEXT, zalo: true }
    if (!res.ok) return failed
    const r = (await res.json()) as WebChatResult
    if (typeof r?.text !== 'string') return failed
    if (r.kind === 'reply') return { from: 'bot', text: r.text, zalo: false }
    return { from: 'bot', text: r.text, zalo: true, zaloText: r.kind === 'zalo' ? r.zaloText : undefined }
  } catch {
    return failed
  }
}

export default function ChatPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const z = useZalo()
  const welcomeId = useId()
  const noticeId = useId()
  const [messages, setMessages] = useState<Message[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const nextId = useRef(0)
  const sending = useRef(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const log = useRef<HTMLDivElement>(null)

  // A phone gets a modal sheet (the page behind is inert, the back gesture closes it, like the cart and the category
  // sheet); a wider screen a floating card beside a page that stays usable.
  useLayoutEffect(() => {
    const d = dialog.current
    if (!d) return
    if (open && !d.open) {
      if (window.matchMedia(SHEET_QUERY).matches) d.showModal()
      else d.show()
    } else if (!open && d.open) d.close()
  }, [open])

  useEffect(() => {
    if (open) input.current?.focus()
  }, [open])

  // Newest message in view: on every new message, and when the panel shows again (after the effect above opened it).
  useLayoutEffect(() => {
    const el = log.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, busy, open])

  const push = (m: NewMessage) => {
    const id = nextId.current++
    setMessages((list) => [...list, { ...m, id }])
  }

  const send = () => {
    const text = draft.trim()
    if (!text || sending.current) return
    sending.current = true
    // Sent from the keyboard on the send button: back to the textbox for the next question.
    input.current?.focus()
    setDraft('')
    setBusy(true)
    push({ from: 'me', text })
    void ask(text)
      .then(push)
      .finally(() => {
        sending.current = false
        setBusy(false)
      })
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    send()
  }

  const onInputKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends, Shift+Enter is a new line. Enter that ends an IME composition (Vietnamese keyboards) is not a send.
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return
    e.preventDefault()
    send()
  }

  // The floating card is not modal, so the browser does not close it on Esc: handled here for both kinds.
  const onPanelKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.nativeEvent.isComposing) return
    e.preventDefault()
    onClose()
  }

  const onLink = () => {
    if (window.matchMedia(SHEET_QUERY).matches) onClose()
  }

  return (
    <dialog
      ref={dialog}
      className={styles.panel}
      aria-label="Trợ lý tư vấn"
      aria-describedby={`${noticeId} ${welcomeId}`}
      onKeyDown={onPanelKey}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      // Closed by the browser itself (a back gesture it does not let us cancel): keep the state in step. The event comes
      // a task after close(), so the one from our own close() can arrive after a quick reopen: then the dialog is open.
      onClose={(e) => {
        if (open && !e.currentTarget.open) onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && e.currentTarget.matches(':modal')) onClose()
      }}
    >
      <div className={styles.head}>
        <div>
          <h2 className={styles.title}>Trợ lý tư vấn</h2>
          <p id={noticeId} className={styles.sub}>
            {WEB_AI_NOTICE}
          </p>
        </div>
        <button type="button" className={styles.close} aria-label="Đóng" onClick={onClose}>
          <X size={22} aria-hidden="true" />
        </button>
      </div>
      <div ref={log} className={styles.log} role="log" aria-live="polite" aria-label="Tin nhắn" tabIndex={0}>
        <ol className={styles.list}>
          <li className={styles.bot}>
            <span className="sr-only">Trợ lý: </span>
            <span id={welcomeId}>{WEB_WELCOME}</span>
          </li>
          {messages.map((m) =>
            m.from === 'me' ? (
              <li key={m.id} className={styles.me}>
                <span className="sr-only">Anh/chị: </span>
                {m.text}
              </li>
            ) : (
              <li key={m.id} className={styles.bot}>
                <span className="sr-only">Trợ lý: </span>
                {splitSiteLinks(m.text, SITE).map((p, i) =>
                  p.kind === 'link' ? (
                    <Link key={i} className={styles.link} href={p.href} onClick={onLink}>
                      {p.href}
                    </Link>
                  ) : (
                    p.text
                  ),
                )}
                {m.zalo ? (
                  <button
                    type="button"
                    className={styles.zalo}
                    disabled={z.disabled}
                    title={z.disabled ? 'Chưa cấu hình số Zalo' : undefined}
                    onClick={() => z.chat(m.zaloText ?? z.defaultText)}
                  >
                    <ChatCircleDots size={20} aria-hidden="true" />
                    <span>Nhắn Zalo cửa hàng</span>
                  </button>
                ) : null}
              </li>
            ),
          )}
          {busy ? (
            <li className={styles.typing}>
              <span className="sr-only">Đang trả lời…</span>
              <span className={styles.dot} aria-hidden="true" />
              <span className={styles.dot} aria-hidden="true" />
              <span className={styles.dot} aria-hidden="true" />
            </li>
          ) : null}
        </ol>
      </div>
      {z.fallbackText ? (
        <div className={styles.fallbackSlot}>
          <ZaloFallback text={z.fallbackText} onClose={z.closeFallback} />
        </div>
      ) : null}
      <form className={styles.form} onSubmit={onSubmit}>
        <textarea
          ref={input}
          className={styles.input}
          aria-label="Câu hỏi của anh/chị"
          placeholder="Nhập câu hỏi…"
          rows={1}
          maxLength={MAX_CHARS}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onInputKey}
        />
        {/* aria-disabled, not disabled, and no focus on press: tapping the button never takes the focus (and the
            phone keyboard) away from the textbox; while a reply is pending a press does nothing. */}
        <button
          type="submit"
          className={styles.send}
          aria-label="Gửi"
          aria-disabled={busy || !draft.trim()}
          onMouseDown={(e) => e.preventDefault()}
        >
          <PaperPlaneRight size={22} aria-hidden="true" />
        </button>
      </form>
    </dialog>
  )
}
