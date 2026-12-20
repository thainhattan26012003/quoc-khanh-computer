'use client'

import { useEffect, useRef, useState } from 'react'

import styles from './BarChart.module.css'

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

const H = 240
const TOP = 12
const BOTTOM = 26
const LEFT = 44
const RIGHT_LINE_LABEL = 60
const RIGHT = 12
const BAR_MAX = 24
const PREV_LABEL = 'Kỳ trước'

/** Thang chia trục: số tròn, 4 khoảng, luôn chứa 0. */
function niceScale(min: number, max: number) {
  const span = max - min || 1
  const raw = span / 4
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) ?? 10) * mag
  const lo = Math.floor(min / step) * step
  const hi = Math.ceil(max / step) * step || step
  const ticks: number[] = []
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v / step) * step)
  return { lo, hi, ticks }
}

/** Đơn vị trục theo độ lớn: "triệu ₫", "nghìn", "" … Ký hiệu lấy từ `format(0)` bỏ chữ số và dấu. */
function axisUnit(absMax: number, format: (n: number) => string) {
  const [div, word] = absMax >= 1e9 ? [1e9, 'tỷ'] : absMax >= 1e6 ? [1e6, 'triệu'] : absMax >= 1e4 ? [1e3, 'nghìn'] : [1, '']
  const symbol = format(0).replace(/[\d\s.,+−-]/g, '')
  return { div, label: [word, symbol].filter(Boolean).join(' ') }
}

function tickText(v: number, div: number) {
  const n = v / div
  const abs = Math.abs(n)
  const s = Number.isInteger(abs) ? String(abs).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : abs.toFixed(1).replace('.', ',')
  return `${n < 0 ? '−' : ''}${s}`
}

/** Cột bo 4px ở đầu dữ liệu, vuông ở chân (chân là đường 0). */
function barPath(x: number, w: number, y0: number, y1: number) {
  const h = Math.abs(y1 - y0)
  if (h < 0.5) return ''
  const r = Math.min(4, w / 2, h)
  if (y1 < y0) return `M${x},${y0}V${y1 + r}q0,-${r} ${r},-${r}h${w - 2 * r}q${r},0 ${r},${r}V${y0}z`
  return `M${x},${y0}V${y1 - r}q0,${r} ${r},${r}h${w - 2 * r}q${r},0 ${r},-${r}V${y0}z`
}

/**
 * Biểu đồ cột (`a`) và đường (`b`) trên MỘT trục y chung (cùng đơn vị, không bao giờ hai trục); `prev` là cột kỳ trước
 * màu nhạt đặt cạnh. SVG tự vẽ; mỗi mốc là một vùng bấm có `tabindex` và tooltip khi rê/tiêu điểm; luôn kèm
 * `<details>` "Xem dạng bảng". Cột mọc từ chân ở lần hiện đầu tiên (H8).
 */
export function BarChart({ data, aLabel, bLabel, format, summary, labelHeader = 'Thời gian' }: BarChartProps) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  const [hover, setHover] = useState<number | null>(null)
  const [fresh, setFresh] = useState(true)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setWidth(Math.max(280, Math.round(el.clientWidth)))
    measure()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    ro?.observe(el)
    const t = setTimeout(() => setFresh(false), 600)
    return () => {
      ro?.disconnect()
      clearTimeout(t)
    }
  }, [])

  const hasB = bLabel != null && data.some((d) => d.b != null)
  const hasPrev = data.some((d) => d.prev != null)
  const values = data.flatMap((d) => [d.a, ...(hasB && d.b != null ? [d.b] : []), ...(d.prev != null ? [d.prev] : [])])
  const { lo, hi, ticks } = niceScale(Math.min(0, ...values), Math.max(0, ...values))
  const unit = axisUnit(Math.max(Math.abs(lo), Math.abs(hi)), format)

  const n = data.length
  const right = hasB ? RIGHT_LINE_LABEL : RIGHT
  const pw = Math.max(1, width - LEFT - right)
  const ph = H - TOP - BOTTOM
  const y = (v: number) => TOP + ph - ((v - lo) / (hi - lo || 1)) * ph
  const band = pw / Math.max(1, n)
  const x = (i: number) => LEFT + band * i + band / 2
  const bw = hasPrev ? Math.min(BAR_MAX, Math.max(3, band * 0.36)) : Math.min(BAR_MAX, Math.max(4, band * 0.62))
  const every = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(pw / 56))))
  const delay = Math.min(12, 160 / Math.max(1, n))
  const y0 = y(0)

  const segments: string[] = []
  if (hasB) {
    let cur: string[] = []
    data.forEach((d, i) => {
      if (d.b == null) {
        if (cur.length > 1) segments.push(cur.join(' '))
        cur = []
      } else cur.push(`${x(i)},${y(d.b)}`)
    })
    if (cur.length > 1) segments.push(cur.join(' '))
  }
  const lastB = hasB ? data.map((d, i) => (d.b != null ? i : -1)).filter((i) => i >= 0).pop() : undefined

  const describe = (d: BarDatum) =>
    [`${d.label}: ${aLabel} ${format(d.a)}`, hasB && d.b != null ? `${bLabel} ${format(d.b)}` : null, d.prev != null ? `${PREV_LABEL} ${format(d.prev)}` : null].filter(Boolean).join(', ')

  const h = hover != null ? data[hover] : null

  return (
    <figure className={styles.figure}>
      {n === 0 ? (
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
          <div ref={box} className={[styles.chart, fresh ? styles.enter : ''].filter(Boolean).join(' ')}>
            <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} role="group" aria-label={summary}>
              <g className={styles.grid}>
                {ticks.map((t) => (
                  <line key={t} x1={LEFT} x2={LEFT + pw} y1={y(t)} y2={y(t)} className={t === 0 ? styles.zero : undefined} />
                ))}
              </g>
              <g className={styles.axis} aria-hidden="true">
                {ticks.map((t) => (
                  <text key={t} x={LEFT - 8} y={y(t) + 4} textAnchor="end">
                    {tickText(t, unit.div)}
                  </text>
                ))}
                {data.map((d, i) =>
                  i % every === 0 ? (
                    <text key={i} x={x(i)} y={H - 6} textAnchor="middle">
                      {d.label}
                    </text>
                  ) : null,
                )}
              </g>
              {h && <line className={styles.guide} x1={x(hover!)} x2={x(hover!)} y1={TOP} y2={TOP + ph} />}
              <g aria-hidden="true">
                {data.map((d, i) => {
                  const style = fresh ? { animationDelay: `${Math.round(i * delay)}ms` } : undefined
                  const ax = hasPrev ? x(i) + 1 : x(i) - bw / 2
                  return (
                    <g key={i}>
                      {d.prev != null && <path className={styles.prev} style={style} d={barPath(x(i) - 1 - bw, bw, y0, y(d.prev))} />}
                      <path className={styles.bar} style={style} d={barPath(ax, bw, y0, y(d.a))} />
                    </g>
                  )
                })}
                {segments.map((pts, k) => (
                  <polyline key={k} className={styles.line} points={pts} />
                ))}
                {hasB &&
                  data.map((d, i) => (d.b != null ? <circle key={i} className={styles.dot} cx={x(i)} cy={y(d.b)} r={hover === i ? 5 : 4} /> : null))}
                {lastB != null && (
                  <text className={styles.endLabel} x={x(lastB) + 10} y={y(data[lastB].b!) + 4}>
                    {bLabel}
                  </text>
                )}
              </g>
              {data.map((d, i) => (
                <rect
                  key={i}
                  className={styles.hit}
                  x={LEFT + band * i}
                  y={TOP}
                  width={band}
                  height={ph}
                  tabIndex={0}
                  role="img"
                  aria-label={describe(d)}
                  onPointerEnter={() => setHover(i)}
                  onPointerLeave={() => setHover((cur) => (cur === i ? null : cur))}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover((cur) => (cur === i ? null : cur))}
                />
              ))}
            </svg>
            {h && (
              <div
                className={styles.tip}
                style={{ left: Math.min(Math.max(x(hover!), 100), width - 100), top: Math.min(y(h.a), hasB && h.b != null ? y(h.b) : y(h.a), y0) }}
                aria-hidden="true"
              >
                <b>{h.label}</b>
                <div>
                  <i>
                    <span className={styles.swBar} />
                    {aLabel}
                  </i>
                  {format(h.a)}
                </div>
                {hasB && h.b != null && (
                  <div>
                    <i>
                      <span className={styles.swLine} />
                      {bLabel}
                    </i>
                    {format(h.b)}
                  </div>
                )}
                {h.prev != null && (
                  <div>
                    <i>
                      <span className={styles.swPrev} />
                      {PREV_LABEL}
                    </i>
                    {format(h.prev)}
                  </div>
                )}
              </div>
            )}
          </div>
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
              {data.map((d, i) => (
                <tr key={i}>
                  <th scope="row">{d.label}</th>
                  <td>{format(d.a)}</td>
                  {hasB && <td>{d.b != null ? format(d.b) : '–'}</td>}
                  {hasPrev && <td>{d.prev != null ? format(d.prev) : '–'}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}
