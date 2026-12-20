import { formatVnd } from '@/lib/domain/money'

/** Dấu trừ của bảng số (U+2212), rộng bằng chữ số nên cột căn phải không lệch. */
const MINUS = '−'

const group = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')

/** Số lượng: `1.234`, `−3`. */
export function qty(n: number): string {
  const r = Math.round(Math.abs(n))
  return `${n < 0 && r !== 0 ? MINUS : ''}${group(r)}`
}

/** Số lượng ở cột "đổi": `+10`, `−3`, `0`. */
export function signedQty(n: number): string {
  const r = Math.round(n)
  return r > 0 ? `+${qty(r)}` : qty(r)
}

/** Tiền: như `formatVnd`, số âm dùng `−`. */
export function money(n: number): string {
  return n < 0 && Math.round(-n) !== 0 ? `${MINUS}${formatVnd(-n)}` : formatVnd(Math.abs(n))
}

/** Tiền ở cột "giá trị đổi": `+6.200.000₫`, `−6.200.000₫`, `0₫`. */
export function signedMoney(n: number): string {
  return Math.round(n) > 0 ? `+${formatVnd(n)}` : money(n)
}

/** Tỷ lệ (0.1904) thành `19,0%`; không có số thì `–`. */
export function pct(n: number | null): string {
  if (n == null || !Number.isFinite(n)) return '–'
  const s = Math.abs(n * 100).toFixed(1).replace('.', ',')
  return `${n < 0 && s !== '0,0' ? MINUS : ''}${s}%`
}

const VN_OFFSET_MS = 7 * 3600_000 // Asia/Ho_Chi_Minh, không đổi giờ mùa hè

/** Ngày giờ Việt Nam `YYYY-MM-DDTHH:mm` của một thời điểm; ngày trơn `YYYY-MM-DD` giữ nguyên. null khi không đọc được. */
function vnParts(iso: string): { day: string; hm: string } | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return { day: iso, hm: '00:00' }
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return null
  const s = new Date(t + VN_OFFSET_MS).toISOString()
  return { day: s.slice(0, 10), hm: s.slice(11, 16) }
}

const dayText = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`

/** `2026-12-20` → `20/12/2026`. Chuỗi không phải ngày thì trả lại nguyên văn. */
export function dmy(isoDay: string): string {
  const p = vnParts(isoDay)
  return p ? dayText(p.day) : isoDay
}

/** Thời điểm ISO → `20/12/2026 09:14` theo giờ Việt Nam. */
export function dmyHm(iso: string): string {
  const p = vnParts(iso)
  return p ? `${dayText(p.day)} ${p.hm}` : iso
}
