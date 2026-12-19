export function formatVnd(n: number): string {
  const r = Math.round(Math.abs(n))
  const grouped = String(r).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${n < 0 && r !== 0 ? '-' : ''}${grouped}₫`
}

const DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín']
const SCALES = ['', 'nghìn', 'triệu']

/** One group of three digits. `leading`: the first group read, so no "không trăm" before a short number. */
function readGroup(g: number, leading: boolean): string {
  const h = Math.floor(g / 100)
  const t = Math.floor(g / 10) % 10
  const u = g % 10
  const out: string[] = []
  if (h > 0 || !leading) out.push(`${DIGITS[h]} trăm`)
  if (t === 1) out.push('mười')
  else if (t >= 2) out.push(`${DIGITS[t]} mươi`)
  else if (u > 0 && (h > 0 || !leading)) out.push('linh')
  if (u === 5 && t >= 1) out.push('lăm')
  else if (u === 1 && t >= 2) out.push('mốt')
  else if (u > 0) out.push(DIGITS[u])
  return out.join(' ')
}

/** Words for 0 < v < 10^9 (groups of three: units, nghìn, triệu). `leading`: nothing was read before it. */
function readBelowBillion(v: number, leading: boolean): string {
  const groups: number[] = []
  for (let r = v; r > 0; r = Math.floor(r / 1000)) groups.push(r % 1000)
  const parts: string[] = []
  for (let i = groups.length - 1; i >= 0; i--) {
    if (groups[i] === 0) continue
    parts.push([readGroup(groups[i], leading && parts.length === 0), SCALES[i]].filter(Boolean).join(' '))
  }
  return parts.join(' ')
}

/** Whole VND amount (≥ 0) in Vietnamese words for the voucher's "Tổng số tiền (viết bằng chữ)": `1250000` → "Một triệu hai trăm năm mươi nghìn đồng". */
export function soTienBangChu(n: number): string {
  const v = Math.round(Math.abs(n))
  if (v === 0) return 'Không đồng'
  const billions = Math.floor(v / 1e9)
  const rest = v % 1e9
  const text = [billions > 0 ? `${soTienBangChu(billions).slice(0, -5).toLowerCase()} tỷ` : '', rest > 0 ? readBelowBillion(rest, billions === 0) : '']
    .filter(Boolean)
    .join(' ')
  return `${text[0].toUpperCase()}${text.slice(1)} đồng`
}
