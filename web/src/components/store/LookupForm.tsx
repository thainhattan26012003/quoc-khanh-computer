'use client'

import { useId, useState, type FormEvent } from 'react'

import { NOT_FOUND_MESSAGE, validatePhone, type LookupOrder } from '@/lib/checkout'
import { normalizePhoneVN } from '@/lib/domain/phone'
import { fetchLookup } from '@/lib/orderApi'

import styles from './Checkout.module.css'
import { Field } from './Field'
import { OrderView } from './OrderView'

/**
 * Phone + order code lookup. On /tra-don it shows the result itself; the success page passes `fixedCode`
 * and `onFound` to reuse the same form when the browser has no saved phone.
 */
export function LookupForm({
  fixedCode,
  onFound,
  submitLabel = 'Tra cứu',
}: {
  fixedCode?: string
  onFound?: (order: LookupOrder, phone: string) => void
  submitLabel?: string
}) {
  const uid = useId()
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [errors, setErrors] = useState<{ phone?: string; code?: string }>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [order, setOrder] = useState<LookupOrder | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (pending) return
    const orderCode = (fixedCode ?? code).trim().toUpperCase()
    const next = { phone: validatePhone(phone) ?? undefined, code: orderCode ? undefined : 'Vui lòng nhập mã đơn' }
    setErrors(next)
    setFormError(null)
    if (next.phone || next.code) {
      document.getElementById(next.phone ? `${uid}-phone` : `${uid}-code`)?.focus()
      return
    }
    setPending(true)
    setOrder(null)
    const normalized = normalizePhoneVN(phone) as string
    const r = await fetchLookup(normalized, orderCode)
    setPending(false)
    if (r.kind === 'ok') {
      if (onFound) onFound(r.order, normalized)
      else setOrder(r.order)
    } else {
      setFormError(r.kind === 'not_found' ? NOT_FOUND_MESSAGE : r.message)
    }
  }

  return (
    <div>
      <form className={styles.lookupForm} onSubmit={submit} noValidate>
        <Field id={`${uid}-phone`} label="Số điện thoại" error={errors.phone}>
          {(aria) => (
            <input
              {...aria}
              className={styles.input}
              name="phone"
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              onBlur={() => setErrors((x) => ({ ...x, phone: phone ? (validatePhone(phone) ?? undefined) : undefined }))}
            />
          )}
        </Field>
        {fixedCode ? null : (
          <Field id={`${uid}-code`} label="Mã đơn" hint="Ví dụ QK251214-AB3D, có trong trang xác nhận đơn." error={errors.code}>
            {(aria) => <input {...aria} className={`${styles.input} ${styles.mono}`} name="code" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} />}
          </Field>
        )}
        {formError ? (
          <p className={styles.formError} role="alert">
            {formError}
          </p>
        ) : null}
        <button type="submit" className={styles.primaryBtn} disabled={pending}>
          {pending ? 'Đang tìm…' : submitLabel}
        </button>
      </form>
      {order ? (
        <section className={styles.result} aria-label={`Đơn ${order.code}`}>
          <p className={styles.codeLabel}>Mã đơn</p>
          <p className={styles.codeSmall} data-testid="order-code">
            {order.code}
          </p>
          <OrderView order={order} />
        </section>
      ) : null}
    </div>
  )
}
