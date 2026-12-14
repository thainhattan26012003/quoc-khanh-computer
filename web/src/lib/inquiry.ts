import { formatVnd } from '@/lib/domain/money'

export const BUDGET_CHIPS = [10_000_000, 15_000_000, 20_000_000, 30_000_000] as const
export const MIN_BUDGET = 1_000_000
export const MAX_BUDGET = 10_000_000_000

export const INQUIRY_RATE_LIMIT_MESSAGE = 'Bạn đã gửi nhiều yêu cầu liên tiếp. Vui lòng thử lại sau ít phút hoặc nhắn Zalo cho cửa hàng.'
export const INQUIRY_RETRY_MESSAGE = 'Chưa gửi được yêu cầu. Kiểm tra kết nối rồi bấm Gửi yêu cầu lại.'
export const INQUIRY_BAD_REQUEST_MESSAGE = 'Yêu cầu chưa hợp lệ. Vui lòng kiểm tra lại thông tin.'

/** Digits only ("15.000.000", "15000000đ"); null when there are none. */
export function parseBudget(v: string): number | null {
  const d = v.replace(/\D/g, '')
  if (!d) return null
  const n = Number(d)
  return Number.isSafeInteger(n) ? n : null
}

export function validateBudget(v: string): string | null {
  const n = parseBudget(v)
  if (n === null) return 'Vui lòng nhập ngân sách (VNĐ)'
  if (n < MIN_BUDGET) return `Ngân sách tối thiểu ${formatVnd(MIN_BUDGET)}`
  if (n > MAX_BUDGET) return 'Ngân sách quá lớn'
  return null
}

export function validateNeeds(v: string): string | null {
  return v.trim().length > 1000 ? 'Tối đa 1000 ký tự' : null
}

export function validateItems(v: string): string | null {
  const t = v.trim()
  if (!t) return 'Vui lòng nhập sản phẩm và số lượng cần báo giá'
  if (t.length > 1000) return 'Tối đa 1000 ký tự'
  return null
}

export function buildInquiryZaloText({ budget, needs }: { budget: number; needs: string }): string {
  const n = needs.trim()
  return n ? `Em cần build PC ngân sách ${formatVnd(budget)}: ${n}` : `Em cần build PC ngân sách ${formatVnd(budget)}.`
}

export type InquiryOutcome =
  | { kind: 'ok' }
  | { kind: 'invalid'; fieldErrors: Record<string, string>; formError?: string }
  | { kind: 'error'; message: string }

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** status 0 = network error or timeout. */
export function mapInquiryResponse(status: number, body: unknown): InquiryOutcome {
  if (status === 201) return { kind: 'ok' }
  if (status === 400) {
    const fe = isRecord(body) && isRecord(body.fieldErrors) ? body.fieldErrors : {}
    const fieldErrors = Object.fromEntries(Object.entries(fe).filter((e): e is [string, string] => typeof e[1] === 'string'))
    if (Object.keys(fieldErrors).length === 0) return { kind: 'invalid', fieldErrors, formError: INQUIRY_BAD_REQUEST_MESSAGE }
    return { kind: 'invalid', fieldErrors }
  }
  if (status === 429) return { kind: 'error', message: INQUIRY_RATE_LIMIT_MESSAGE }
  return { kind: 'error', message: INQUIRY_RETRY_MESSAGE }
}

export type InquiryBody = {
  type: 'build' | 'quote'
  customerName: string
  phone: string
  budget?: number
  needs?: string
  items?: string
  website?: string
}

export async function postInquiry(body: InquiryBody): Promise<InquiryOutcome> {
  try {
    const res = await fetch('/api/inquiries/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    })
    let json: unknown = null
    try {
      json = await res.json()
    } catch {
      // no body
    }
    return mapInquiryResponse(res.status, json)
  } catch {
    return mapInquiryResponse(0, null)
  }
}

export function buildQuoteZaloText(items: string): string {
  return `Em cần báo giá sỉ: ${items.trim()}`
}
