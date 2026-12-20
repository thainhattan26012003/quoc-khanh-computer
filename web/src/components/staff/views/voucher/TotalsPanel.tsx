import { money, qty, signedMoney } from '@/components/staff/ui/fmt'
import type { VoucherType } from '@/lib/inventory/voucherTypes'

import { isPriced, isTaxed, stocktakeDiff, type EditorLine } from './editorState'
import styles from './VoucherEditor.module.css'

type Money = { amount: number; vatAmount: number; total: number }

function stocktakeSums(lines: readonly Pick<EditorLine, 'qty' | 'stockQty' | 'avgCost'>[]) {
  const s = { overQty: 0, overValue: 0, underQty: 0, underValue: 0 }
  for (const l of lines) {
    if (l.qty == null) continue
    const d = stocktakeDiff(l)
    if (d.diff > 0) {
      s.overQty += d.diff
      s.overValue += d.value
    } else if (d.diff < 0) {
      s.underQty += d.diff
      s.underValue += d.value
    }
  }
  return s
}

const pieces = (lines: readonly Pick<EditorLine, 'qty'>[]) => lines.reduce((n, l) => n + (l.qty ?? 0), 0)

/** Một số chính của phiếu cho thanh dính đáy trên điện thoại. */
export function barSummary(type: VoucherType, lines: readonly EditorLine[], m: Money): { label: string; value: string } {
  if (type === 'stocktake') {
    const s = stocktakeSums(lines)
    const v = s.overValue + s.underValue
    return { label: 'Giá trị chênh', value: v === 0 ? money(0) : signedMoney(v) }
  }
  if (isPriced(type)) return { label: 'Tổng cộng', value: money(m.total) }
  return { label: 'Tổng số lượng', value: `${qty(pieces(lines))} chiếc` }
}

/**
 * Khối tổng dưới lưới. Phiếu có giá: tiền hàng, thuế, tổng cộng; kiểm kê: thừa, thiếu, giá trị chênh;
 * khách trả, xuất hủy: tổng số lượng. Số trên màn hình đang soạn chỉ để xem, số lưu là số server tính.
 */
export function TotalsPanel({ type, lines, money: m }: { type: VoucherType; lines: readonly EditorLine[]; money: Money }) {
  if (type === 'stocktake') {
    const s = stocktakeSums(lines)
    const v = s.overValue + s.underValue
    return (
      <dl className={styles.totals}>
        <dt>Thừa</dt>
        <dd className={s.overQty ? styles.pos : undefined}>
          {s.overQty ? `+${qty(s.overQty)}` : '0'} chiếc · {s.overValue ? signedMoney(s.overValue) : money(0)}
        </dd>
        <dt>Thiếu</dt>
        <dd className={s.underQty ? styles.neg : undefined}>
          {qty(s.underQty)} chiếc · {money(s.underValue)}
        </dd>
        <dt className={styles.grand}>Giá trị chênh</dt>
        <dd className={styles.grand}>{v === 0 ? money(0) : signedMoney(v)}</dd>
      </dl>
    )
  }
  if (isPriced(type)) {
    return (
      <dl className={styles.totals}>
        {isTaxed(type) && (
          <>
            <dt>Tiền hàng</dt>
            <dd>{money(m.amount)}</dd>
            <dt>Thuế GTGT</dt>
            <dd>{money(m.vatAmount)}</dd>
          </>
        )}
        <dt className={styles.grand}>{type === 'opening' ? 'Giá trị tồn đầu kỳ' : 'Tổng cộng'}</dt>
        <dd className={styles.grand}>{money(m.total)}</dd>
      </dl>
    )
  }
  return (
    <dl className={styles.totals}>
      <dt>Số mã</dt>
      <dd>{qty(lines.length)}</dd>
      <dt className={styles.grand}>Tổng số lượng</dt>
      <dd className={styles.grand}>{qty(pieces(lines))} chiếc</dd>
    </dl>
  )
}
