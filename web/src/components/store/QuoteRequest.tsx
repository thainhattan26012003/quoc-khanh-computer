'use client'

import { X } from '@phosphor-icons/react/dist/ssr'
import { useId, useRef, useState } from 'react'

import { InquiryForm } from './InquiryForm'
import styles from './QuoteRequest.module.css'

/** "Yêu cầu báo giá sỉ" button that opens a modal <dialog> with the quote form. */
export function QuoteRequest() {
  const titleId = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        className={styles.trigger}
        onClick={() => {
          setOpen(true)
          dialog.current?.showModal()
        }}
      >
        Yêu cầu báo giá sỉ
      </button>
      <dialog ref={dialog} className={styles.dialog} aria-labelledby={titleId} onClose={() => setOpen(false)} onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
        <div className={styles.head}>
          <h2 id={titleId} className={styles.title}>
            Yêu cầu báo giá sỉ
          </h2>
          <button type="button" className={styles.close} aria-label="Đóng" onClick={() => dialog.current?.close()}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {open ? <InquiryForm type="quote" /> : null}
      </dialog>
    </>
  )
}
