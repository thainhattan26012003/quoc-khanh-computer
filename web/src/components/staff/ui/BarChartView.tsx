'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import styles from './BarChart.module.css'
import { placeTip } from './chartScale'

/** Một mốc đã định dạng sẵn ở server: số để vẽ, chữ để đọc. */
export type ViewDatum = { label: string; a: number; b?: number; prev?: number; aText: string; bText?: string; prevText?: string }

export type BarChartViewProps = {
  data: ViewDatum[]
  aLabel: string
  bLabel?: string
  prevLabel: string
  summary: string
  lo: number
  hi: number
  ticks: { value: number; text: string }[]
}

const H = 240
const TOP = 12
const BOTTOM = 26
const LEFT = 44
const RIGHT_LINE_LABEL = 60
const RIGHT = 12
const BAR_MAX = 24

/** Cột bo 4px ở đầu dữ liệu, vuông ở chân (chân là đường 0). */
function barPath(x: number, w: number, y0: number, y1: number) {
  const h = Math.abs(y1 - y0)
  if (h < 0.5) return ''
  const r = Math.min(4, w / 2, h)
  if (y1 < y0) return `M${x},${y0}V${y1 + r}q0,-${r} ${r},-${r}h${w - 2 * r}q${r},0 ${r},${r}V${y0}z`
  return `M${x},${y0}V${y1 - r}q0,${r} ${r},${r}h${w - 2 * r}q${r},0 ${r},-${r}V${y0}z`
}

/**
 * Phần client của BarChart: chỉ nhận chuỗi và số (qua được ranh giới server → client). Vẽ SVG theo bề rộng khung,
 * tooltip khi rê/tiêu điểm (không ra ngoài khung, lật xuống khi phía trên hết chỗ), cột mọc ở lần đầu (H8).
 */
export function BarChartView({ data, aLabel, bLabel, prevLabel, summary, lo, hi, ticks }: BarChartViewProps) {
  const box = useRef<HTMLDivElement>(null)
  const tip = useRef<HTMLDivElement>(null)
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

  const describe = (d: ViewDatum) =>
    [`${d.label}: ${aLabel} ${d.aText}`, hasB && d.bText != null ? `${bLabel} ${d.bText}` : null, d.prevText != null ? `${prevLabel} ${d.prevText}` : null].filter(Boolean).join(', ')

  const h = hover != null ? data[hover] : null
  const anchor = h ? Math.min(y(h.a), hasB && h.b != null ? y(h.b) : y0, h.prev != null ? y(h.prev) : y0, y0) : 0

  // Đặt tooltip sau khi biết kích thước thật của nó (chỉ đổi style, không vẽ lại).
  useLayoutEffect(() => {
    const t = tip.current
    if (!t || hover == null) return
    const p = placeTip({ x: x(hover), anchor: anchor + 4, w: t.offsetWidth, h: t.offsetHeight, width })
    t.style.left = `${p.left}px`
    t.style.top = `${p.top}px`
    t.dataset.below = String(p.below)
  })

  return (
    <div ref={box} className={[styles.chart, fresh ? styles.enter : ''].filter(Boolean).join(' ')}>
      <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} role="group" aria-label={summary}>
        <g className={styles.grid}>
          {ticks.map((t) => (
            <line key={t.value} x1={LEFT} x2={LEFT + pw} y1={y(t.value)} y2={y(t.value)} className={t.value === 0 ? styles.zero : undefined} />
          ))}
        </g>
        <g className={styles.axis} aria-hidden="true">
          {ticks.map((t) => (
            <text key={t.value} x={LEFT - 8} y={y(t.value) + 4} textAnchor="end">
              {t.text}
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
        {hover != null && <line className={styles.guide} x1={x(hover)} x2={x(hover)} y1={TOP} y2={TOP + ph} />}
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
          {hasB && data.map((d, i) => (d.b != null ? <circle key={i} className={styles.dot} cx={x(i)} cy={y(d.b)} r={hover === i ? 5 : 4} /> : null))}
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
        <div ref={tip} className={styles.tip} aria-hidden="true">
          <b>{h.label}</b>
          <div>
            <i>
              <span className={styles.swBar} />
              {aLabel}
            </i>
            {h.aText}
          </div>
          {hasB && h.bText != null && (
            <div>
              <i>
                <span className={styles.swLine} />
                {bLabel}
              </i>
              {h.bText}
            </div>
          )}
          {h.prevText != null && (
            <div>
              <i>
                <span className={styles.swPrev} />
                {prevLabel}
              </i>
              {h.prevText}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
