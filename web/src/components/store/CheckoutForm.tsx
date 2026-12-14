'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent } from 'react'

import {
  LAST_ORDER_KEY,
  buildLineViews,
  cartSignature,
  cartTotals,
  describeNotices,
  diffDisplayed,
  makeIdempotencyKey,
  priceNotice,
  readSeenPrices,
  resolveKey,
  toSeenPrices,
  validateName,
  validatePhone,
  writeSeenPrices,
  type FieldName,
  type KeyState,
  type LastOrder,
  type Notices,
} from '@/lib/checkout'
import { formatVnd } from '@/lib/domain/money'
import { normalizePhoneVN } from '@/lib/domain/phone'
import { fetchCartItems, postCheckout } from '@/lib/orderApi'

import styles from './Checkout.module.css'
import { Field } from './Field'
import { useCart } from './CartProvider'
import { Subtotal } from './CartLines'
import { useCartItems } from './useCartItems'

type Errors = Partial<Record<FieldName, string>>
type Payment = 'cod' | 'bank_transfer'

const FIELD_ID: Record<FieldName, string> = {
  customerName: 'co-name',
  phone: 'co-phone',
  address: 'co-address',
  note: 'co-note',
  payment: 'co-pay-cod',
}
const FIELD_LABEL: Record<FieldName, string> = {
  customerName: 'Họ và tên',
  phone: 'Số điện thoại',
  address: 'Địa chỉ giao hàng',
  note: 'Ghi chú',
  payment: 'Hình thức thanh toán',
}
const price = (p: number | null) => (p === null ? 'Báo giá sau' : formatVnd(p))

export function CheckoutForm() {
  const router = useRouter()
  const cart = useCart()
  const { status, items, reload, retry, apply } = useCartItems()

  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [note, setNote] = useState('')
  const [payment, setPayment] = useState<Payment>('cod')
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [lineNotice, setLineNotice] = useState<string | null>(null)
  const [blocked, setBlocked] = useState<ReadonlySet<string>>(new Set())
  const [notices, setNotices] = useState<Notices | null>(null)
  const [submitNotice, setSubmitNotice] = useState<Notices | null>(null)
  const [pending, setPending] = useState(false)
  const [redirecting, setRedirecting] = useState(false)
  const [summaryTick, setSummaryTick] = useState(0)
  const [moreOpen, setMoreOpen] = useState(false)

  const honeypot = useRef<HTMLInputElement>(null)
  const inflight = useRef(false)
  const keyState = useRef<KeyState | null>(null)
  const summary = useRef<HTMLDivElement>(null)
  const noticed = useRef(false)

  const views = buildLineViews(cart.lines, items, blocked)
  const totals = cartTotals(views)

  // Once per visit: compare the fresh data with what the drawer/cart page last showed, then remember it.
  useEffect(() => {
    if (status !== 'ready' || noticed.current || views.length === 0) return
    noticed.current = true
    const n = describeNotices(readSeenPrices(), views)
    setNotices(n.changed.length || n.unavailable.length ? n : null)
    writeSeenPrices(toSeenPrices(views))
  }, [status, views])

  useEffect(() => {
    if (summaryTick > 0) summary.current?.focus()
  }, [summaryTick])

  const setField = (setter: (v: string) => void, field: FieldName) => (v: string) => {
    setter(v)
    setErrors((e) => (e[field] ? { ...e, [field]: undefined } : e)) // errors clear on edit, they are only (re)checked on blur
  }
  const blurCheck = (field: 'customerName' | 'phone', value: string) => {
    const msg = field === 'customerName' ? validateName(value) : validatePhone(value)
    setErrors((e) => ({ ...e, [field]: msg ?? undefined }))
  }

  const focusField = (field: FieldName) => document.getElementById(FIELD_ID[field])?.focus()

  function showErrors(next: Errors) {
    setErrors(next)
    const keys = (Object.keys(next) as FieldName[]).filter((k) => next[k])
    if (keys.length === 0) return
    if (next.address || next.note) setMoreOpen(true)
    if (keys.length === 1) requestAnimationFrame(() => focusField(keys[0]))
    else setSummaryTick((n) => n + 1)
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (inflight.current || redirecting) return
    setFormError(null)
    setLineNotice(null)

    const local: Errors = {}
    const nameErr = validateName(name)
    const phoneErr = validatePhone(phone)
    if (nameErr) local.customerName = nameErr
    if (phoneErr) local.phone = phoneErr
    if (Object.keys(local).length > 0) return showErrors(local)
    if (totals.availableCount === 0) return setFormError('Giỏ hàng chưa có sản phẩm để đặt.')

    inflight.current = true
    setPending(true)
    setSubmitNotice(null)

    // Prices may have moved since this page loaded: re-read them and never post a stale cart.
    const ids = [...new Set(views.map((v) => v.productId))]
    const fresh = await fetchCartItems(ids)
    if (!fresh) {
      inflight.current = false
      setPending(false)
      return setFormError('Chưa kiểm tra được giá mới nhất. Kiểm tra kết nối rồi bấm Đặt hàng lại.')
    }
    const freshMap = new Map(fresh.map((i) => [i.id, i]))
    const diff = diffDisplayed(views, freshMap)
    if (diff.changed.length > 0 || diff.unavailable.length > 0) {
      apply(fresh, ids)
      writeSeenPrices(toSeenPrices(buildLineViews(cart.lines, freshMap, blocked)))
      noticed.current = true
      setNotices(null)
      setSubmitNotice(diff)
      inflight.current = false
      setPending(false)
      return
    }
    const shownTotal = totals.subtotal
    const lines = views.filter((v) => v.available).map((v) => ({ productId: v.productId, qty: v.qty }))
    keyState.current = resolveKey(keyState.current, cartSignature(lines), makeIdempotencyKey)
    const normalized = normalizePhoneVN(phone) as string
    const outcome = await postCheckout({
      idempotencyKey: keyState.current.key,
      customerName: name.trim(),
      phone: normalized,
      address: address.trim() || undefined,
      note: note.trim() || undefined,
      payment,
      lines,
      website: honeypot.current?.value || undefined,
    })

    if (outcome.kind === 'ok') {
      const stash: LastOrder = {
        code: outcome.code,
        phone: normalized,
        customerName: name.trim(),
        total: outcome.total,
        payment: outcome.payment,
        ...(outcome.vietqrUrl ? { vietqrUrl: outcome.vietqrUrl } : {}),
        lines: views.filter((v) => v.available && v.item).map((v) => ({ name: v.item!.name, qty: v.qty, unitPrice: v.unitPrice })),
        ...(priceNotice(shownTotal, outcome.total) ? { priceNotice: priceNotice(shownTotal, outcome.total)! } : {}),
      }
      try {
        window.sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify(stash))
      } catch {
        // The success page then asks for the phone instead.
      }
      keyState.current = null // next order gets a fresh key
      setRedirecting(true)
      cart.clear() // before navigating, so a back-button never shows a stale cart
      router.push(`/dat-hang/${encodeURIComponent(outcome.code)}`)
      return // inflight stays true: the page is going away, no second submit
    }

    inflight.current = false
    setPending(false)
    if (outcome.kind === 'invalid') {
      if (outcome.formError) setFormError(outcome.formError)
      showErrors(outcome.fieldErrors)
    } else if (outcome.kind === 'lines') {
      const bad = outcome.lineErrors.map((l) => l.productId)
      setBlocked((b) => new Set([...b, ...bad]))
      setLineNotice('Một số sản phẩm vừa thay đổi hoặc không còn bán. Đơn chưa được gửi, vui lòng xem lại danh sách rồi đặt lại.')
      noticed.current = false // let the refreshed data produce a new price notice
      reload()
    } else {
      setFormError(outcome.message) // rate_limited | retry; the same key is kept for the retry
    }
  }

  if (redirecting) {
    return (
      <div className={styles.page}>
        <p className={styles.muted} role="status">
          Đang chuyển đến đơn hàng…
        </p>
      </div>
    )
  }

  if (status === 'ready' && views.length === 0) {
    return (
      <div className={styles.page}>
        <h1 className={styles.h1}>Đặt hàng</h1>
        <p className={styles.lead}>Giỏ hàng đang trống.</p>
        <Link className={styles.secondaryBtn} href="/">
          Tiếp tục xem sản phẩm
        </Link>
      </div>
    )
  }

  const errorKeys = (Object.keys(errors) as FieldName[]).filter((k) => errors[k])

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>Đặt hàng</h1>

      {notices ? (
        <div className={styles.notice} role="status">
          {notices.changed.length > 0 ? (
            <>
              <p className={styles.noticeTitle}>Giá đã thay đổi</p>
              <ul>
                {notices.changed.map((c) => (
                  <li key={c.productId}>
                    {c.name}: {price(c.from)} → {price(c.to)}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {notices.unavailable.length > 0 ? (
            <>
              <p className={styles.noticeTitle}>Sản phẩm không còn bán</p>
              <ul>
                {notices.unavailable.map((u) => (
                  <li key={u.productId}>{u.name ?? 'Một sản phẩm trong giỏ'} đã được loại khỏi đơn.</li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      ) : null}
      {submitNotice ? (
        <div className={styles.notice} role="alert">
          <p className={styles.noticeTitle}>Giá đã cập nhật. Vui lòng kiểm tra rồi bấm Đặt hàng lại.</p>
          <ul>
            {submitNotice.changed.map((c) => (
              <li key={c.productId}>
                Giá đã cập nhật: {c.name} {price(c.from)} → {price(c.to)}
              </li>
            ))}
            {submitNotice.unavailable.map((u) => (
              <li key={u.productId}>{u.name ?? 'Một sản phẩm'} không còn bán và đã được loại khỏi đơn.</li>
            ))}
          </ul>
        </div>
      ) : null}
      {lineNotice ? (
        <p className={styles.notice} role="alert">
          {lineNotice}
        </p>
      ) : null}

      <div className={styles.layout}>
        <form className={styles.form} onSubmit={submit} noValidate>
          {errorKeys.length > 1 ? (
            <div ref={summary} className={styles.summary} role="alert" tabIndex={-1}>
              <p className={styles.noticeTitle}>Vui lòng kiểm tra {errorKeys.length} mục sau</p>
              <ul>
                {errorKeys.map((k) => (
                  <li key={k}>
                    <a
                      href={`#${FIELD_ID[k]}`}
                      onClick={(e) => {
                        e.preventDefault()
                        focusField(k)
                      }}
                    >
                      {FIELD_LABEL[k]}: {errors[k]}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <Field id="co-name" label="Họ và tên" error={errors.customerName}>
            {(aria) => (
              <input
                {...aria}
                className={styles.input}
                name="customerName"
                autoComplete="name"
                aria-required="true"
                maxLength={80}
                value={name}
                onChange={(e) => setField(setName, 'customerName')(e.target.value)}
                onBlur={() => blurCheck('customerName', name)}
              />
            )}
          </Field>
          <Field id="co-phone" label="Số điện thoại" hint="Cửa hàng gọi số này để xác nhận đơn." error={errors.phone}>
            {(aria) => (
              <input
                {...aria}
                className={styles.input}
                name="phone"
                type="tel"
                autoComplete="tel"
                inputMode="tel"
                aria-required="true"
                value={phone}
                onChange={(e) => setField(setPhone, 'phone')(e.target.value)}
                onBlur={() => blurCheck('phone', phone)}
              />
            )}
          </Field>

          <details className={styles.more} open={moreOpen} onToggle={(e) => setMoreOpen(e.currentTarget.open)}>
            <summary className={styles.moreSummary}>Thêm địa chỉ giao hàng</summary>
            <Field id="co-address" label="Địa chỉ giao hàng" optional error={errors.address}>
              {(aria) => <textarea {...aria} className={styles.input} name="address" autoComplete="street-address" rows={2} maxLength={300} value={address} onChange={(e) => setField(setAddress, 'address')(e.target.value)} />}
            </Field>
            <Field id="co-note" label="Ghi chú" optional error={errors.note}>
              {(aria) => <textarea {...aria} className={styles.input} name="note" rows={2} maxLength={500} value={note} onChange={(e) => setField(setNote, 'note')(e.target.value)} />}
            </Field>
          </details>

          <fieldset className={styles.pay}>
            <legend className={styles.label}>Hình thức thanh toán</legend>
            <div className={styles.payGrid}>
              {(
                [
                  ['cod', 'Thanh toán khi nhận hàng', 'Trả tiền mặt cho nhân viên giao hàng (COD)'],
                  ['bank_transfer', 'Chuyển khoản ngân hàng', 'Quét mã QR sau khi đặt đơn'],
                ] as const
              ).map(([value, title, sub]) => (
                <label key={value} className={`${styles.payCard} ${payment === value ? styles.payOn : ''}`}>
                  <input id={value === 'cod' ? 'co-pay-cod' : 'co-pay-bank'} className={styles.payInput} type="radio" name="payment" value={value} checked={payment === value} onChange={() => setPayment(value)} />
                  <span className={styles.payTitle}>{title}</span>
                  <span className={styles.paySub}>{sub}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {/* Honeypot: real visitors never see or fill it. */}
          <div className={styles.trap} aria-hidden="true">
            <label>
              Website
              <input ref={honeypot} name="website" type="text" tabIndex={-1} autoComplete="off" />
            </label>
          </div>

          {formError ? (
            <p className={styles.formError} role="alert">
              {formError}
            </p>
          ) : null}
          {status === 'error' ? (
            <p className={styles.formError} role="alert">
              Chưa tải được giá mới nhất.{' '}
              <button type="button" className={styles.linkBtn} onClick={retry}>
                Thử lại
              </button>
            </p>
          ) : null}

          <button type="submit" className={styles.primaryBtn} disabled={pending || status !== 'ready' || totals.availableCount === 0}>
            {pending ? 'Đang gửi…' : 'Đặt hàng'}
          </button>
        </form>

        <aside className={styles.aside} aria-labelledby="co-summary-title">
          <h2 id="co-summary-title" className={styles.h2}>
            Đơn hàng của bạn
          </h2>
          {status === 'ready' ? (
            <>
              <ul className={styles.orderLines}>
                {views.map((v) => (
                  <li key={v.productId} className={styles.orderLine}>
                    {v.available && v.item ? (
                      <>
                        <span>
                          {v.item.name} <span className={styles.muted}>× {v.qty}</span>
                        </span>
                        <span className={styles.num}>{v.contactForPrice ? 'Báo giá sau' : formatVnd(v.lineTotal)}</span>
                      </>
                    ) : (
                      <>
                        <span className={styles.muted}>Sản phẩm không còn bán</span>
                        <button type="button" className={styles.linkBtn} onClick={() => cart.remove(v.productId)}>
                          Xóa
                        </button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
              <Subtotal views={views} />
            </>
          ) : (
            <p className={styles.muted}>Đang cập nhật giá mới nhất…</p>
          )}
          <Link className={styles.linkBtn} href="/gio-hang">
            Sửa giỏ hàng
          </Link>
        </aside>
      </div>
    </div>
  )
}
