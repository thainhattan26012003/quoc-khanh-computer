import type { ReactNode } from 'react'

import styles from './Checkout.module.css'

export type FieldAria = { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined }

/** Label above, error below the control and linked to it with aria-describedby. */
export function Field({
  id,
  label,
  optional,
  hint,
  error,
  children,
}: {
  id: string
  label: string
  optional?: boolean
  hint?: string
  error?: string | null
  children: (aria: FieldAria) => ReactNode
}) {
  const hintId = `${id}-hint`
  const errId = `${id}-err`
  const describedBy = [error ? errId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
        {optional ? <span className={styles.optional}> (không bắt buộc)</span> : null}
      </label>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': describedBy })}
      {hint ? (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errId} className={styles.error}>
          {error}
        </p>
      ) : null}
    </div>
  )
}
