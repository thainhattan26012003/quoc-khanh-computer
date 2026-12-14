'use client'

import { useId, useRef, useState, type FormEvent } from 'react'

import { validateName, validatePhone } from '@/lib/checkout'
import { formatVnd } from '@/lib/domain/money'
import { normalizePhoneVN } from '@/lib/domain/phone'
import {
  BUDGET_CHIPS,
  buildInquiryZaloText,
  buildQuoteZaloText,
  parseBudget,
  postInquiry,
  validateBudget,
  validateItems,
  validateNeeds,
} from '@/lib/inquiry'

import checkout from './Checkout.module.css'
import { Field } from './Field'
import styles from './Inquiry.module.css'
import { ZaloButton } from './ZaloButton'

type Errors = Partial<Record<'customerName' | 'phone' | 'budget' | 'needs' | 'items', string>>

export function InquiryForm({ type }: { type: 'build' | 'quote' }) {
  const uid = useId()
  const id = (k: string) => `${uid}-${k}`
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [budget, setBudget] = useState('')
  const [needs, setNeeds] = useState('')
  const [items, setItems] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState<{ zaloText: string } | null>(null)
  const honeypot = useRef<HTMLInputElement>(null)
  const inflight = useRef(false)

  const clear = (k: keyof Errors) => setErrors((e) => (e[k] ? { ...e, [k]: undefined } : e))

  function validate(): Errors {
    const e: Errors = {}
    const n = validateName(name)
    const p = validatePhone(phone)
    if (n) e.customerName = n
    if (p) e.phone = p
    if (type === 'build') {
      const b = validateBudget(budget)
      const nd = validateNeeds(needs)
      if (b) e.budget = b
      if (nd) e.needs = nd
    } else {
      const it = validateItems(items)
      if (it) e.items = it
    }
    return e
  }

  const focusFirst = (e: Errors) => {
    const order: (keyof Errors)[] = ['customerName', 'phone', 'budget', 'needs', 'items']
    const k = order.find((x) => e[x])
    if (k) requestAnimationFrame(() => document.getElementById(id(k))?.focus())
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    if (inflight.current) return
    setFormError(null)
    const local = validate()
    setErrors(local)
    if (Object.keys(local).length > 0) return focusFirst(local)

    inflight.current = true
    setPending(true)
    const budgetN = parseBudget(budget)
    const out = await postInquiry({
      type,
      customerName: name.trim(),
      phone: normalizePhoneVN(phone) as string,
      ...(type === 'build' ? { budget: budgetN ?? undefined, needs: needs.trim() || undefined } : { items: items.trim() }),
      website: honeypot.current?.value || undefined,
    })
    inflight.current = false
    setPending(false)
    if (out.kind === 'ok') {
      setSent({ zaloText: type === 'build' ? buildInquiryZaloText({ budget: budgetN ?? 0, needs }) : buildQuoteZaloText(items) })
      return
    }
    if (out.kind === 'invalid') {
      const next: Errors = {}
      for (const [k, v] of Object.entries(out.fieldErrors)) if (k in { customerName: 1, phone: 1, budget: 1, needs: 1, items: 1 }) next[k as keyof Errors] = v
      setErrors(next)
      if (out.formError) setFormError(out.formError)
      return focusFirst(next)
    }
    setFormError(out.message)
  }

  if (sent) {
    return (
      <div className={styles.success} role="status">
        <p className={styles.successTitle}>Đã nhận yêu cầu</p>
        <p className={styles.successText}>Yêu cầu đã được gửi tới cửa hàng. Bạn cũng có thể nhắn qua Zalo: bấm nút dưới, nội dung yêu cầu được sao chép sẵn để dán vào.</p>
        <ZaloButton text={sent.zaloText} copiedLabel="Đã sao chép, dán vào Zalo" />
      </div>
    )
  }

  const budgetN = parseBudget(budget)
  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <Field id={id('customerName')} label="Họ và tên" error={errors.customerName}>
        {(aria) => (
          <input
            {...aria}
            className={checkout.input}
            name="customerName"
            autoComplete="name"
            aria-required="true"
            maxLength={80}
            value={name}
            onChange={(e) => {
              setName(e.target.value)
              clear('customerName')
            }}
            onBlur={() => setErrors((e) => ({ ...e, customerName: validateName(name) ?? undefined }))}
          />
        )}
      </Field>
      <Field id={id('phone')} label="Số điện thoại" hint="Số điện thoại để cửa hàng liên hệ lại." error={errors.phone}>
        {(aria) => (
          <input
            {...aria}
            className={checkout.input}
            name="phone"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            aria-required="true"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value)
              clear('phone')
            }}
            onBlur={() => setErrors((e) => ({ ...e, phone: validatePhone(phone) ?? undefined }))}
          />
        )}
      </Field>

      {type === 'build' ? (
        <>
          <Field id={id('budget')} label="Ngân sách (VNĐ)" hint={budgetN ? `Khoảng ${formatVnd(budgetN)}` : 'Ví dụ 15000000'} error={errors.budget}>
            {(aria) => (
              <>
                <input
                  {...aria}
                  className={checkout.input}
                  name="budget"
                  inputMode="numeric"
                  autoComplete="off"
                  aria-required="true"
                  value={budget}
                  onChange={(e) => {
                    setBudget(e.target.value)
                    clear('budget')
                  }}
                />
                <div className={styles.chips} role="group" aria-label="Chọn nhanh ngân sách">
                  {BUDGET_CHIPS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`${styles.chip} ${budgetN === c ? styles.chipOn : ''}`}
                      aria-pressed={budgetN === c}
                      onClick={() => {
                        setBudget(String(c))
                        clear('budget')
                      }}
                    >
                      {c / 1_000_000} triệu
                    </button>
                  ))}
                </div>
              </>
            )}
          </Field>
          <Field id={id('needs')} label="Nhu cầu" optional hint="Dùng để làm gì: chơi game nào, đồ họa, văn phòng…" error={errors.needs}>
            {(aria) => (
              <textarea
                {...aria}
                className={checkout.input}
                name="needs"
                rows={3}
                maxLength={1000}
                value={needs}
                onChange={(e) => {
                  setNeeds(e.target.value)
                  clear('needs')
                }}
              />
            )}
          </Field>
        </>
      ) : (
        <Field id={id('items')} label="Sản phẩm cần báo giá" hint="Tên sản phẩm hoặc cấu hình, kèm số lượng." error={errors.items}>
          {(aria) => (
            <textarea
              {...aria}
              className={checkout.input}
              name="items"
              rows={4}
              maxLength={1000}
              aria-required="true"
              value={items}
              onChange={(e) => {
                setItems(e.target.value)
                clear('items')
              }}
            />
          )}
        </Field>
      )}

      {/* Honeypot: real visitors never see or fill it. */}
      <div className={styles.trap} aria-hidden="true">
        <label>
          Website
          <input ref={honeypot} name="website" type="text" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      {formError ? (
        <p className={checkout.formError} role="alert">
          {formError}
        </p>
      ) : null}
      <button type="submit" className={checkout.primaryBtn} disabled={pending}>
        {pending ? 'Đang gửi…' : 'Gửi yêu cầu'}
      </button>
    </form>
  )
}
