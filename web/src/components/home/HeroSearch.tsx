'use client'

import { MagnifyingGlass } from '@phosphor-icons/react/dist/ssr'
import { useId, useRef, type FormEvent } from 'react'

import { openSearchWith } from '../store/searchEvent'
import styles from './HeroSearch.module.css'

/** The hero's main action: a big field that hands the typed text to the header's search popover. */
export function HeroSearch() {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    openSearchWith(input.current?.value.trim() ?? '', input.current, false)
  }

  return (
    <form className={styles.form} role="search" onSubmit={submit}>
      <label className={styles.label} htmlFor={id}>
        Tìm laptop, PC, linh kiện
      </label>
      <div className={styles.row}>
        <MagnifyingGlass className={styles.icon} size={22} aria-hidden="true" />
        <input ref={input} id={id} className={styles.input} type="search" name="q" autoComplete="off" enterKeyHint="search" placeholder="Ví dụ: laptop văn phòng, RTX 4060, chuột Logitech" />
        <button type="submit" className={styles.btn}>
          Tìm
        </button>
      </div>
    </form>
  )
}
