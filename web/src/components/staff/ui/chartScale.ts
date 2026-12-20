// Phép tính thuần của BarChart (trục, đơn vị, chỗ đặt tooltip): chạy được ở server và trình duyệt, test riêng được.

export type Scale = { lo: number; hi: number; ticks: number[] }

/**
 * Thang trục y: số tròn, khoảng 4 nấc, luôn chứa 0, bước ≥ 1 (tiền và số lượng là số nguyên).
 * Mọi giá trị bằng 0: chỉ một nấc 0 ở chân, miền [0, 1] để cột 0 nằm trên đường chân.
 */
export function niceScale(min: number, max: number): Scale {
  const lo0 = Math.min(0, min)
  const hi0 = Math.max(0, max)
  if (hi0 - lo0 === 0) return { lo: 0, hi: 1, ticks: [0] }
  const raw = (hi0 - lo0) / 4
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = Math.max(1, ([1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) ?? 10) * mag)
  const lo = Math.floor(lo0 / step) * step
  const hi = Math.ceil(hi0 / step) * step
  const ticks: number[] = []
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v / step) * step)
  return { lo, hi, ticks }
}

/** Đơn vị trục theo độ lớn ("triệu ₫", "nghìn", "₫"…): ký hiệu lấy từ `format(0)` sau khi bỏ chữ số và dấu. */
export function axisUnit(absMax: number, format: (n: number) => string): { div: number; label: string } {
  const [div, word] = absMax >= 1e9 ? [1e9, 'tỷ'] : absMax >= 1e6 ? [1e6, 'triệu'] : absMax >= 1e4 ? [1e3, 'nghìn'] : [1, '']
  const symbol = format(0).replace(/[\d\s.,+−-]/g, '')
  return { div, label: [word, symbol].filter(Boolean).join(' ') }
}

/** Nhãn một nấc trục theo đơn vị `div`: `7,5`, `1.200`, `−2,5`. */
export function tickText(v: number, div: number): string {
  const n = v / div
  const abs = Math.abs(n)
  const s = Number.isInteger(abs) ? String(abs).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : abs.toFixed(1).replace('.', ',')
  return `${n < 0 && s !== '0' ? '−' : ''}${s}`
}

const GAP = 10

/**
 * Góc trên trái của tooltip rộng `w`, cao `h` cho mốc ở hoành độ `x`, đỉnh dữ liệu ở tung độ `anchor`, trong khung rộng
 * `width`: căn giữa theo `x` nhưng không ra ngoài khung; đặt phía trên, không đủ chỗ thì lật xuống dưới đỉnh.
 */
export function placeTip(p: { x: number; anchor: number; w: number; h: number; width: number }): { left: number; top: number; below: boolean } {
  const left = Math.max(0, Math.min(p.x - p.w / 2, p.width - p.w))
  const above = p.anchor - GAP - p.h
  return above >= 0 ? { left, top: above, below: false } : { left, top: p.anchor + GAP, below: true }
}
