'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'

import { LAST_ORDER_KEY, parseLastOrder, showVietQr, type LastOrder, type ShownOrder } from '@/lib/checkout'
import { formatVnd } from '@/lib/domain/money'
import { awaitsPayment } from '@/lib/domain/orderStatus'
import { buildZaloOrderText } from '@/lib/domain/zaloText'
import { fetchLookup } from '@/lib/orderApi'

import styles from './Checkout.module.css'
import { LookupForm } from './LookupForm'
import { OrderView } from './OrderView'
import { useStoreSettings } from './StoreSettings'
import { VietQr } from './VietQr'
import { ZaloButton } from './ZaloButton'

type State =
  | { kind: 'loading' }
  | { kind: 'need-phone' }
  | { kind: 'error'; message: string }
  | {
      kind: 'ok'
      order: ShownOrder
      phone: string
      customerName: string
      fresh: boolean
      /** Lookup-specific problem; the order itself is still fully shown. */
      note: string | null
      priceNotice: { shown: number; charged: number } | null
    }

function readLastOrder(): LastOrder | null {
  try {
    return parseLastOrder(window.sessionStorage.getItem(LAST_ORDER_KEY))
  } catch {
    return null // unreadable storage behaves like "nothing saved"
  }
}

function fromStash(last: LastOrder): ShownOrder | null {
  if (last.total === undefined || !last.payment || !last.lines) return null
  return { code: last.code, status: null, payment: last.payment, lines: last.lines, total: last.total, vietqrUrl: last.vietqrUrl }
}

export function OrderSuccess({ code }: { code: string }) {
  const { zaloGreeting } = useStoreSettings()
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [host, setHost] = useState('')

  const load = useCallback(async () => {
    const last = readLastOrder()
    if (!last || last.code !== code) return setState({ kind: 'need-phone' })
    const customerName = last.customerName.trim() || '(khách)'
    const stash = fromStash(last)
    // Render from the 201 stash at once; the lookup only refreshes the status.
    if (stash) setState({ kind: 'ok', order: stash, phone: last.phone, customerName, fresh: true, note: null, priceNotice: last.priceNotice ?? null })
    else setState({ kind: 'loading' })
    const r = await fetchLookup(last.phone, code)
    if (r.kind === 'ok') {
      setState({ kind: 'ok', order: r.order, phone: last.phone, customerName, fresh: true, note: null, priceNotice: last.priceNotice ?? null })
    } else if (stash) {
      if (r.kind === 'rate_limited' || r.kind === 'error') {
        setState((s) => (s.kind === 'ok' ? { ...s, note: r.message } : s))
      }
    } else if (r.kind === 'not_found') setState({ kind: 'need-phone' })
    else setState({ kind: 'error', message: r.message })
  }, [code])

  useEffect(() => {
    setHost(window.location.host)
    void load()
  }, [load])

  if (state.kind === 'loading') {
    return (
      <div className={styles.page} aria-busy="true">
        <p className={styles.muted} role="status">
          Đang tải đơn hàng…
        </p>
      </div>
    )
  }

  if (state.kind === 'error') {
    return (
      <div className={styles.page}>
        <h1 className={styles.h1}>Chưa tải được đơn hàng</h1>
        <p className={styles.formError} role="alert">
          {state.message}
        </p>
        <button type="button" className={styles.secondaryBtn} onClick={() => void load()}>
          Thử lại
        </button>
      </div>
    )
  }

  if (state.kind === 'need-phone') {
    return (
      <div className={styles.page}>
        <h1 className={styles.h1}>Xem đơn hàng</h1>
        <p className={styles.lead}>Để bảo vệ thông tin, hãy nhập số điện thoại đã dùng khi đặt đơn này.</p>
        <LookupForm
          fixedCode={code}
          submitLabel="Xem đơn"
          onFound={(order, phone) => setState({ kind: 'ok', order, phone, customerName: '(khách)', fresh: false, note: null, priceNotice: null })}
        />
      </div>
    )
  }

  const { order, phone, customerName, fresh, note, priceNotice } = state
  const zaloText = buildZaloOrderText(
    { code: order.code, lines: order.lines, total: order.total, payment: order.payment, customerName, phone },
    zaloGreeting || 'Chào cửa hàng',
    host || 'website cửa hàng',
  )
  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>{fresh ? 'Đặt hàng thành công' : 'Đơn hàng của bạn'}</h1>
      {priceNotice ? (
        <p className={styles.notice} role="status">
          Tổng đơn đã được cập nhật theo giá hiện tại: {formatVnd(priceNotice.charged)} (trước đó hiển thị {formatVnd(priceNotice.shown)})
        </p>
      ) : null}
      <p className={styles.codeLabel}>Mã đơn</p>
      <p className={styles.code} data-testid="order-code">
        {order.code}
      </p>

      {showVietQr(order) && order.vietqrUrl ? <VietQr url={order.vietqrUrl} total={order.total} code={order.code} /> : null}
      {order.payment === 'bank_transfer' && !order.vietqrUrl && (order.status === null || awaitsPayment(order.status)) ? (
        <p className={styles.hintLine}>Cửa hàng sẽ gửi thông tin tài khoản để bạn chuyển khoản.</p>
      ) : null}

      <div className={styles.handoff}>
        <ZaloButton variant="primary" label="Gửi đơn cho cửa hàng qua Zalo" copiedLabel="Đã sao chép ✓" text={zaloText} />
        <p className={styles.hintLine}>Cửa hàng sẽ gọi lại xác nhận trong giờ làm việc</p>
      </div>

      {note ? (
        <p className={styles.notice} role="status">
          {note}{' '}
          <button type="button" className={styles.linkBtn} onClick={() => void load()}>
            Tải lại trạng thái
          </button>
        </p>
      ) : null}

      <OrderView order={order} />

      <p className={styles.links}>
        <Link href="/tra-don">Tra cứu đơn khác</Link>
        <Link href="/">Tiếp tục mua sắm</Link>
      </p>
    </div>
  )
}
