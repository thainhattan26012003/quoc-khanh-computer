'use client'

import { ChatCircleDots } from '@phosphor-icons/react/dist/ssr'
import { useCallback, useId, useState } from 'react'
import { toast } from 'sonner'

import { zaloChatUrl } from '@/lib/domain/zaloText'

import { useStoreSettings } from './StoreSettings'
import styles from './ZaloButton.module.css'

export function zaloLabel(ownerDisplayName: string): string {
  return ownerDisplayName.trim() ? `Hỏi ${ownerDisplayName.trim()} qua Zalo` : 'Chat Zalo với cửa hàng'
}

function safeZaloUrl(phone: string): string | null {
  try {
    return zaloChatUrl(phone)
  } catch {
    return null
  }
}

/** Shared by the header button and the mobile bottom bar. */
export function useZalo() {
  const settings = useStoreSettings()
  const url = safeZaloUrl(settings.zaloPhone)
  const [fallbackText, setFallbackText] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const chat = useCallback(
    async (text: string) => {
      if (!url) return
      setFallbackText(null)
      setCopied(false)
      // Open synchronously inside the click so popup blockers allow it; the copy runs alongside.
      let copy: Promise<void>
      try {
        copy = navigator.clipboard.writeText(text)
      } catch (e) {
        copy = Promise.reject(e)
      }
      window.open(url, '_blank', 'noopener')
      try {
        await copy
        setCopied(true)
        toast.success('Đã sao chép, dán vào Zalo để gửi')
      } catch {
        setFallbackText(text)
        toast.error('Chưa sao chép được. Hãy chọn đoạn chữ bên dưới và sao chép.')
      }
    },
    [url],
  )

  return {
    disabled: !url,
    label: zaloLabel(settings.ownerDisplayName),
    defaultText: `${settings.zaloGreeting || 'Chào cửa hàng'}, em cần tư vấn.`,
    chat,
    /** True after the last click copied the text; lets a caller swap its label. */
    copied,
    fallbackText,
    closeFallback: () => setFallbackText(null),
  }
}

export function ZaloFallback({ text, onClose }: { text: string; onClose: () => void }) {
  const id = useId()
  return (
    <div className={styles.fallback} role="group" aria-label="Đoạn chữ để sao chép">
      <label className={styles.fallbackHint} htmlFor={id}>
        Chọn đoạn chữ này, sao chép rồi dán vào Zalo:
      </label>
      <textarea id={id} aria-label="Nội dung để dán vào Zalo" className={styles.fallbackText} readOnly rows={3} value={text} onFocus={(e) => e.currentTarget.select()} />
      <button type="button" className={styles.fallbackClose} onClick={onClose}>
        Đóng
      </button>
    </div>
  )
}

export function ZaloButton({
  text,
  label,
  copiedLabel,
  variant = 'primary',
}: {
  text: string
  label?: string
  /** Shown instead of the label after the text was copied successfully. */
  copiedLabel?: string
  variant?: 'primary' | 'secondary'
}) {
  const z = useZalo()
  return (
    <span className={styles.wrap}>
      <button
        type="button"
        className={`${styles.btn} ${variant === 'primary' ? styles.primary : styles.secondary}`}
        disabled={z.disabled}
        title={z.disabled ? 'Chưa cấu hình số Zalo' : undefined}
        onClick={() => z.chat(text)}
      >
        <ChatCircleDots size={20} aria-hidden="true" />
        <span>{z.copied && copiedLabel ? copiedLabel : (label ?? z.label)}</span>
      </button>
      {z.fallbackText ? <ZaloFallback text={z.fallbackText} onClose={z.closeFallback} /> : null}
    </span>
  )
}
