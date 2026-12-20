import styles from './BarChart.module.css'
import { BarChartView, type ViewDatum } from './BarChartView'
import { axisUnit, niceScale, tickText } from './chartScale'

export type BarDatum = { label: string; a: number; b?: number; prev?: number }

export type BarChartProps = {
  data: BarDatum[]
  /** Tên chuỗi cột (vd. "Doanh thu"). */
  aLabel: string
  /** Tên chuỗi đường (vd. "Lãi gộp"); cùng đơn vị với cột, chung một trục y. */
  bLabel?: string
  /** Định dạng một giá trị (tooltip, bảng). Ký hiệu đơn vị của nó (vd. "₫") ghi lên trục. */
  format: (n: number) => string
  /** Một câu tóm tắt biểu đồ cho trình đọc màn hình. */
  summary: string
  /** Tiêu đề cột mốc trong bảng "Xem dạng bảng". */
  labelHeader?: string
}

const PREV_LABEL = 'Kỳ trước'

/**
 * Biểu đồ cột (`a`) và đường (`b`) trên MỘT trục y chung (cùng đơn vị, không bao giờ hai trục); `prev` là cột kỳ trước
 * màu nhạt đặt cạnh. Server component: gọi `format` ngay tại đây (giá trị, nấc trục, đơn vị) rồi giao chuỗi và số cho
 * phần client `BarChartView`, nên view server truyền `format={money}` được. Luôn kèm `<details>` "Xem dạng bảng".
 */
export function BarChart({ data, aLabel, bLabel, format, summary, labelHeader = 'Thời gian' }: BarChartProps) {
  const hasB = bLabel != null && data.some((d) => d.b != null)
  const hasPrev = data.some((d) => d.prev != null)
  const values = data.flatMap((d) => [d.a, ...(hasB && d.b != null ? [d.b] : []), ...(d.prev != null ? [d.prev] : [])])
  const { lo, hi, ticks } = niceScale(Math.min(0, ...values), Math.max(0, ...values))
  const unit = axisUnit(Math.max(0, ...values.map(Math.abs)), format)
  const view: ViewDatum[] = data.map((d) => ({
    label: d.label,
    a: d.a,
    aText: format(d.a),
    ...(hasB && d.b != null ? { b: d.b, bText: format(d.b) } : {}),
    ...(d.prev != null ? { prev: d.prev, prevText: format(d.prev) } : {}),
  }))

  return (
    <figure className={styles.figure}>
      {data.length === 0 ? (
        <p className={styles.none}>Không có số liệu trong kỳ này.</p>
      ) : (
        <>
          <div className={styles.top}>
            {(hasB || hasPrev) && (
              <ul className={styles.legend} aria-hidden="true">
                <li>
                  <span className={styles.swBar} />
                  {aLabel}
                </li>
                {hasB && (
                  <li>
                    <span className={styles.swLine} />
                    {bLabel}
                  </li>
                )}
                {hasPrev && (
                  <li>
                    <span className={styles.swPrev} />
                    {PREV_LABEL}
                  </li>
                )}
              </ul>
            )}
            {unit.label && <span className={styles.unit}>{unit.label}</span>}
          </div>
          <BarChartView
            data={view}
            aLabel={aLabel}
            bLabel={hasB ? bLabel : undefined}
            prevLabel={PREV_LABEL}
            summary={summary}
            lo={lo}
            hi={hi}
            ticks={ticks.map((t) => ({ value: t, text: tickText(t, unit.div) }))}
          />
        </>
      )}
      <details className={styles.asTable}>
        <summary>Xem dạng bảng</summary>
        <div className={styles.tableWrap} role="region" aria-label={`${summary}, dạng bảng`} tabIndex={0}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">{labelHeader}</th>
                <th scope="col">{aLabel}</th>
                {hasB && <th scope="col">{bLabel}</th>}
                {hasPrev && <th scope="col">{PREV_LABEL}</th>}
              </tr>
            </thead>
            <tbody>
              {view.map((d, i) => (
                <tr key={i}>
                  <th scope="row">{d.label}</th>
                  <td>{d.aText}</td>
                  {hasB && <td>{d.bText ?? '–'}</td>}
                  {hasPrev && <td>{d.prevText ?? '–'}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}
