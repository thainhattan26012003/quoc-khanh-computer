'use client'

import { ChatTeardropText } from '@phosphor-icons/react/dist/ssr'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ComponentType } from 'react'
import { toast } from 'sonner'

import styles from './Chat.module.css'

type PanelProps = { open: boolean; onClose: () => void }

const noSubscribe = () => () => {}

/**
 * Round button in the bottom-right corner that opens the shop's chat assistant. The panel's code is a separate chunk,
 * fetched on the first click only: a visitor who never opens the chat downloads none of it. The import is handled
 * here rather than with React.lazy so a chunk that fails to load (weak 4G) ends in a toast and a retry on the next
 * click, not in an error thrown into the layout (the storefront has no error boundary that could contain it).
 */
export function ChatLauncher() {
  // Shown once hydrated: a button in the server HTML would do nothing when tapped early. Fixed, so it shifts nothing.
  const hydrated = useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  )
  const [Panel, setPanel] = useState<ComponentType<PanelProps> | null>(null)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const refocus = useRef(false)

  // Closing hands the focus back to this button, once the render that drops its `inert` is committed.
  useEffect(() => {
    if (open || !refocus.current) return
    refocus.current = false
    button.current?.focus()
  }, [open])

  const show = () => {
    if (Panel) return setOpen(true)
    if (loading) return
    setLoading(true)
    import('./ChatPanel')
      .then((m) => {
        setPanel(() => m.default)
        setOpen(true)
      })
      .catch(() => toast.error('Chưa mở được khung chat. Anh/chị bấm lại giúp em.'))
      .finally(() => setLoading(false))
  }

  const close = useCallback(() => {
    refocus.current = true
    setOpen(false)
  }, [])

  if (!hydrated) return null
  return (
    <div className={styles.root}>
      {/* While the panel is open it covers this button; inert keeps the hidden button out of the tab order. */}
      <button
        ref={button}
        type="button"
        className={styles.launcher}
        aria-label="Mở trợ lý tư vấn"
        aria-haspopup="dialog"
        aria-busy={loading || undefined}
        inert={open}
        onClick={show}
      >
        <ChatTeardropText size={28} weight="fill" aria-hidden="true" />
      </button>
      {Panel ? <Panel open={open} onClose={close} /> : null}
    </div>
  )
}
