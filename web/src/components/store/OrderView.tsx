import { formatVnd } from '@/lib/domain/money'
import { ORDER_STATUS_LABEL, PAYMENT_LABEL, type ShownOrder } from '@/lib/checkout'

import styles from './Checkout.module.css'

/** Status, lines and total of one order. Shared by the success page and /tra-don. */
export function OrderView({ order }: { order: ShownOrder }) {
  const hasQuote = order.lines.some((l) => l.unitPrice === 0)
  return (
    <div className={styles.orderBox}>
      <dl className={styles.facts}>
        {order.status ? (
          <div>
            <dt>Trạng thái</dt>
            <dd>
              <span className={styles.status} data-status={order.status}>
                {ORDER_STATUS_LABEL[order.status]}
              </span>
            </dd>
          </div>
        ) : null}
        <div>
          <dt>Thanh toán</dt>
          <dd>{PAYMENT_LABEL[order.payment]}</dd>
        </div>
      </dl>
      <ul className={styles.orderLines}>
        {order.lines.map((l, i) => (
          <li key={i} className={styles.orderLine}>
            <span>
              {l.name} <span className={styles.muted}>× {l.qty}</span>
            </span>
            <span className={styles.num}>{l.unitPrice === 0 ? 'Báo giá sau' : formatVnd(l.unitPrice * l.qty)}</span>
          </li>
        ))}
      </ul>
      <p className={styles.orderTotal}>
        <span>Tổng cộng</span>
        <strong>{formatVnd(order.total)}</strong>
      </p>
      <p className={styles.hintLine}>{hasQuote ? 'Tổng chưa gồm sản phẩm báo giá sau và phí ship (nếu có)' : 'Chưa gồm phí ship (nếu có)'}</p>
    </div>
  )
}
