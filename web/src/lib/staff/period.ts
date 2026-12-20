/** Kỳ xem của màn hình quản trị. Ngày là ngày Việt Nam `YYYY-MM-DD`. */
import { vnDay } from '@/lib/inventory/voucherTypes'

export type RangeKey = 'today' | '7d' | 'month' | 'last-month' | 'quarter' | 'year' | 'custom'

export type ResolvedRange = {
  key: RangeKey
  from: string
  to: string
  prevFrom: string
  prevTo: string
  label: string
  /**
   * true khi tham số URL bị bỏ và kỳ rơi về 'month': khóa lạ, hoặc kỳ tùy chọn sai (ngày sai, from > to, tương lai,
   * quá 366 ngày). Màn hình hiện `Notice warn` (kế hoạch mục 5.4). Không có `range` thì không tính là rơi về.
   */
  fellBack: boolean
}

const LABEL: Record<Exclude<RangeKey, 'custom'>, string> = {
  today: 'Hôm nay',
  '7d': '7 ngày',
  month: 'Tháng này',
  'last-month': 'Tháng trước',
  quarter: 'Quý này',
  year: 'Năm nay',
}

/** Kỳ tùy chọn dài nhất, tính cả hai đầu. */
const MAX_CUSTOM_DAYS = 366
const DAY_MS = 86400_000

// Ngày `YYYY-MM-DD` tính như ngày UTC: chỉ cộng trừ ngày, không dính múi giờ.
const toMs = (day: string) => Date.parse(`${day}T00:00:00Z`)
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const addDays = (day: string, n: number) => fromMs(toMs(day) + n * DAY_MS)
const spanDays = (from: string, to: string) => Math.round((toMs(to) - toMs(from)) / DAY_MS) + 1
/** Ngày đầu tháng lệch `offset` tháng so với tháng của `day`. */
function monthStart(day: string, offset = 0): string {
  const d = new Date(toMs(day))
  return fromMs(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1))
}
const monthEnd = (day: string) => addDays(monthStart(day, 1), -1)
/** Ngày `YYYY-MM-DD` → `DD/MM/YYYY`. */
export const dmy = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`

/**
 * Chuỗi `YYYY-MM-DD` là ngày có thật (không nhận 2026-02-30), năm 1900–9999: năm 0000 làm `::date` của Postgres lỗi,
 * nên mọi ngày lấy từ URL đi qua hàm này trước khi vào SQL.
 */
export function isRealDay(v: unknown): v is string {
  return (
    typeof v === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    Number(v.slice(0, 4)) >= 1900 &&
    !Number.isNaN(toMs(v)) &&
    fromMs(toMs(v)) === v
  )
}

/** Kỳ trước: cùng số ngày, ngay trước `from`. */
function sameLengthBefore(from: string, to: string): { prevFrom: string; prevTo: string } {
  const prevTo = addDays(from, -1)
  return { prevFrom: addDays(prevTo, -(spanDays(from, to) - 1)), prevTo }
}

/**
 * Kỳ xem từ tham số URL `?range=&from=&to=`. Khóa lạ thì về 'month'. 'custom' cần from ≤ to ≤ hôm nay và không quá
 * 366 ngày (tính cả hai đầu), sai thì cũng về 'month'. Kỳ trước: cùng số ngày ngay trước `from`; riêng 'month' và
 * 'last-month' là trọn tháng liền trước. "Hôm nay" theo giờ Việt Nam.
 */
export function resolveRange(key: unknown, from: unknown, to: unknown, now: Date): ResolvedRange {
  const today = vnDay(now)
  switch (key) {
    case 'today': {
      const prev = addDays(today, -1)
      return {
        key,
        from: today,
        to: today,
        prevFrom: prev,
        prevTo: prev,
        label: LABEL.today,
        fellBack: false,
      }
    }
    case '7d': {
      const f = addDays(today, -6)
      return {
        key,
        from: f,
        to: today,
        ...sameLengthBefore(f, today),
        label: LABEL['7d'],
        fellBack: false,
      }
    }
    case 'last-month': {
      const f = monthStart(today, -1)
      const prevFrom = monthStart(today, -2)
      return {
        key,
        from: f,
        to: monthEnd(f),
        prevFrom,
        prevTo: monthEnd(prevFrom),
        label: LABEL['last-month'],
        fellBack: false,
      }
    }
    case 'quarter': {
      const d = new Date(toMs(today))
      const f = fromMs(Date.UTC(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) * 3, 1))
      return {
        key,
        from: f,
        to: today,
        ...sameLengthBefore(f, today),
        label: LABEL.quarter,
        fellBack: false,
      }
    }
    case 'year': {
      const f = `${today.slice(0, 4)}-01-01`
      return {
        key,
        from: f,
        to: today,
        ...sameLengthBefore(f, today),
        label: LABEL.year,
        fellBack: false,
      }
    }
    case 'custom':
      if (
        isRealDay(from) &&
        isRealDay(to) &&
        from <= to &&
        to <= today &&
        spanDays(from, to) <= MAX_CUSTOM_DAYS
      ) {
        return {
          key,
          from,
          to,
          ...sameLengthBefore(from, to),
          label: `${dmy(from)} – ${dmy(to)}`,
          fellBack: false,
        }
      }
      break
  }
  const prevFrom = monthStart(today, -1)
  return {
    key: 'month',
    from: monthStart(today),
    to: today,
    prevFrom,
    prevTo: monthEnd(prevFrom),
    label: LABEL.month,
    fellBack: key !== undefined && key !== '' && key !== 'month',
  }
}
