import type { CartLine } from '@/lib/cart'
import { awaitsPayment } from '@/lib/domain/orderStatus'
import { normalizePhoneVN } from '@/lib/domain/phone'
import { computeTotals } from '@/lib/domain/totals'
import type { OrderStatus, PaymentMethod, StockStatus } from '@/lib/domain/types'

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

export const LAST_ORDER_KEY = 'qk-last-order-v1'
export const SEEN_PRICES_KEY = 'qk-seen-prices-v1'

export type OrderLine = { name: string; qty: number; unitPrice: number }

/**
 * Saved in sessionStorage right after a 201. It carries everything the success page needs to render
 * (code, total, QR, Zalo text) so a failed lookup never makes the order disappear.
 */
export type LastOrder = {
  code: string
  phone: string
  customerName: string
  total?: number
  payment?: PaymentMethod
  vietqrUrl?: string
  lines?: OrderLine[]
  /** Set when the charged total differs from the subtotal the customer was shown. */
  priceNotice?: { shown: number; charged: number }
}

export function parseLastOrder(raw: string | null): LastOrder | null {
  let v: unknown
  try {
    v = raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
  if (!isRecord(v) || typeof v.code !== 'string' || typeof v.phone !== 'string') return null
  const out: LastOrder = { code: v.code, phone: v.phone, customerName: typeof v.customerName === 'string' ? v.customerName : '' }
  if (typeof v.total === 'number') out.total = v.total
  if (v.payment === 'cod' || v.payment === 'bank_transfer') out.payment = v.payment
  if (typeof v.vietqrUrl === 'string') out.vietqrUrl = v.vietqrUrl
  if (Array.isArray(v.lines) && v.lines.every((l) => isRecord(l) && typeof l.name === 'string' && typeof l.qty === 'number' && typeof l.unitPrice === 'number')) {
    out.lines = v.lines as OrderLine[]
  }
  if (isRecord(v.priceNotice) && typeof v.priceNotice.shown === 'number' && typeof v.priceNotice.charged === 'number') {
    out.priceNotice = { shown: v.priceNotice.shown, charged: v.priceNotice.charged }
  }
  return out
}

export function priceNotice(shown: number, charged: number): { shown: number; charged: number } | null {
  return shown === charged ? null : { shown, charged }
}

/** What changed between the lines on screen and freshly fetched data (lines already unavailable are not re-reported). */
export function diffDisplayed(displayed: LineView[], fresh: ReadonlyMap<string, CartItemData>): Notices {
  const changed: Notices['changed'] = []
  const unavailable: Notices['unavailable'] = []
  for (const v of displayed) {
    if (!v.available || !v.item) continue
    const now = fresh.get(v.productId)
    if (!now) unavailable.push({ productId: v.productId, name: v.item.name })
    else if (now.price !== v.item.price) changed.push({ productId: v.productId, name: v.item.name, from: v.item.price, to: now.price })
  }
  return { changed, unavailable }
}

/** What the cart UI needs about a product; always fetched from the server, never stored client-side. */
export type CartItemData = {
  id: string
  name: string
  slug: string
  image: string | null
  price: number | null
  stockStatus: StockStatus
}

export type LineView = {
  productId: string
  qty: number
  item: CartItemData | null
  /** False when the product is missing/unpublished (or rejected by the server): excluded from totals and checkout. */
  available: boolean
  contactForPrice: boolean
  unitPrice: number
  lineTotal: number
}

export function buildLineViews(
  lines: CartLine[],
  items: ReadonlyMap<string, CartItemData>,
  blocked: ReadonlySet<string> = new Set(),
): LineView[] {
  return lines.map((l) => {
    const item = items.get(l.productId) ?? null
    const available = item !== null && !blocked.has(l.productId)
    const contactForPrice = available && item.price === null
    const unitPrice = available && item.price !== null ? item.price : 0
    return { productId: l.productId, qty: l.qty, item, available, contactForPrice, unitPrice, lineTotal: unitPrice * l.qty }
  })
}

export function cartTotals(views: LineView[]) {
  const live = views.filter((v) => v.available)
  const { subtotal } = computeTotals(live.map((v) => ({ unitPrice: v.unitPrice, qty: v.qty })))
  return {
    subtotal,
    hasContactForPrice: live.some((v) => v.contactForPrice),
    availableCount: live.length,
  }
}

export type SeenPrices = Record<string, { name: string; price: number | null }>

export function toSeenPrices(views: LineView[]): SeenPrices {
  const out: SeenPrices = {}
  for (const v of views) if (v.available && v.item) out[v.productId] = { name: v.item.name, price: v.item.price }
  return out
}

export type Notices = {
  changed: { productId: string; name: string; from: number | null; to: number | null }[]
  unavailable: { productId: string; name: string | null }[]
}

export function describeNotices(seen: SeenPrices, views: LineView[]): Notices {
  const changed: Notices['changed'] = []
  const unavailable: Notices['unavailable'] = []
  for (const v of views) {
    const before = seen[v.productId]
    if (!v.available) {
      unavailable.push({ productId: v.productId, name: before?.name ?? null })
    } else if (before && v.item && before.price !== v.item.price) {
      changed.push({ productId: v.productId, name: v.item.name, from: before.price, to: v.item.price })
    }
  }
  return { changed, unavailable }
}

export function readSeenPrices(): SeenPrices {
  try {
    const raw = window.sessionStorage.getItem(SEEN_PRICES_KEY)
    const data: unknown = raw ? JSON.parse(raw) : {}
    return data && typeof data === 'object' && !Array.isArray(data) ? (data as SeenPrices) : {}
  } catch {
    return {}
  }
}

export function writeSeenPrices(seen: SeenPrices): void {
  try {
    window.sessionStorage.setItem(SEEN_PRICES_KEY, JSON.stringify(seen))
  } catch {
    // Storage blocked: the notice is a nicety, never required.
  }
}

// ---- Validation -----------------------------------------------------------------------------

export const PHONE_ERROR = 'Số điện thoại chưa đúng (ví dụ 0905 123 456)'
export const NAME_ERROR = 'Vui lòng nhập họ tên'

export function validateName(v: string): string | null {
  const t = v.trim()
  if (!t) return NAME_ERROR
  if (t.length > 80) return 'Tối đa 80 ký tự'
  return null
}

export function validatePhone(v: string): string | null {
  if (!v.trim()) return 'Vui lòng nhập số điện thoại'
  return normalizePhoneVN(v) ? null : PHONE_ERROR
}

// ---- Checkout response mapping --------------------------------------------------------------

export const RATE_LIMIT_MESSAGE =
  'Bạn đã đặt nhiều đơn liên tiếp. Vui lòng thử lại sau ít phút hoặc nhắn Zalo cho cửa hàng.'
export const RETRY_MESSAGE =
  'Chưa gửi được đơn. Kiểm tra kết nối rồi bấm Đặt hàng lại, đơn sẽ không bị tạo trùng.'
export const BAD_REQUEST_MESSAGE = 'Đơn hàng chưa hợp lệ. Vui lòng kiểm tra lại thông tin.'

export type FieldName = 'customerName' | 'phone' | 'address' | 'note' | 'payment'
const FIELDS: readonly FieldName[] = ['customerName', 'phone', 'address', 'note', 'payment']

export type LineError = { productId: string; reason: 'not_found' | 'unavailable' }

export type CheckoutOutcome =
  | { kind: 'ok'; code: string; total: number; payment: PaymentMethod; vietqrUrl: string | undefined }
  | { kind: 'invalid'; fieldErrors: Partial<Record<FieldName, string>>; formError?: string }
  | { kind: 'lines'; lineErrors: LineError[] }
  | { kind: 'rate_limited'; message: string }
  | { kind: 'retry'; message: string }

/** status 0 means the request never got an answer (network error or timeout). */
export function mapCheckoutResponse(status: number, body: unknown): CheckoutOutcome {
  const b = isRecord(body) ? body : {}
  if (status === 201) {
    if (typeof b.code === 'string' && typeof b.total === 'number' && (b.payment === 'cod' || b.payment === 'bank_transfer')) {
      return { kind: 'ok', code: b.code, total: b.total, payment: b.payment, vietqrUrl: typeof b.vietqrUrl === 'string' ? b.vietqrUrl : undefined }
    }
    return { kind: 'retry', message: RETRY_MESSAGE }
  }
  if (status === 429) return { kind: 'rate_limited', message: RATE_LIMIT_MESSAGE }
  if (status === 400) {
    if (Array.isArray(b.lineErrors) && b.lineErrors.length > 0) return { kind: 'lines', lineErrors: b.lineErrors as LineError[] }
    if (isRecord(b.fieldErrors)) {
      const fieldErrors: Partial<Record<FieldName, string>> = {}
      const rest: string[] = []
      for (const [k, v] of Object.entries(b.fieldErrors)) {
        if (typeof v !== 'string') continue
        if ((FIELDS as readonly string[]).includes(k)) fieldErrors[k as FieldName] = k === 'phone' ? PHONE_ERROR : v
        else rest.push(v)
      }
      return { kind: 'invalid', fieldErrors, ...(rest.length ? { formError: rest[0] } : {}) }
    }
    return { kind: 'invalid', fieldErrors: {}, formError: BAD_REQUEST_MESSAGE }
  }
  return { kind: 'retry', message: RETRY_MESSAGE }
}

// ---- Idempotency key policy -----------------------------------------------------------------

export type KeyState = { key: string; sig: string }

/** Order-insensitive fingerprint of what is being ordered. */
export function cartSignature(lines: CartLine[]): string {
  return [...lines]
    .map((l) => `${l.productId}:${l.qty}`)
    .sort()
    .join('|')
}

/**
 * Same cart contents -> the same key, so a retry after a network error/500/timeout replays the order
 * instead of duplicating it. Changed contents -> a fresh key. After a 201 the caller drops its state (null).
 */
export function resolveKey(prev: KeyState | null, sig: string, generate: () => string): KeyState {
  return prev && prev.sig === sig ? prev : { key: generate(), sig }
}

/** crypto.randomUUID is secure-context only; fall back so a LAN/http preview still works. */
export function makeIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

// ---- Order lookup ---------------------------------------------------------------------------

export { ORDER_STATUS_LABEL } from '@/lib/domain/orderStatus'

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  cod: 'Thanh toán khi nhận hàng',
  bank_transfer: 'Chuyển khoản',
}

/** What the success page renders: a lookup result, or the stash from the 201 with status unknown (null). */
export type ShownOrder = {
  code: string
  status: OrderStatus | null
  payment: PaymentMethod
  lines: OrderLine[]
  total: number
  vietqrUrl?: string
}

export type LookupOrder = {
  code: string
  status: OrderStatus
  payment: PaymentMethod
  lines: { name: string; qty: number; unitPrice: number }[]
  total: number
  createdAt: string
  vietqrUrl?: string
}

export const NOT_FOUND_MESSAGE = 'Không tìm thấy đơn. Kiểm tra lại số điện thoại và mã đơn.'
export const LOOKUP_BUSY_MESSAGE =
  'Hệ thống đang bận, chưa tải được trạng thái đơn. Bạn vẫn có thể gửi đơn qua Zalo hoặc tra lại sau ít phút.'
export const LOOKUP_ERROR_MESSAGE =
  'Chưa tải được trạng thái đơn, hãy kiểm tra kết nối. Bạn vẫn có thể gửi đơn qua Zalo hoặc tra lại sau ít phút.'

export type LookupOutcome =
  | { kind: 'ok'; order: LookupOrder }
  | { kind: 'not_found' }
  | { kind: 'rate_limited'; message: string }
  | { kind: 'error'; message: string }

export function mapLookupResponse(status: number, body: unknown): LookupOutcome {
  if (status === 200 && isRecord(body) && typeof body.code === 'string' && Array.isArray(body.lines)) {
    return { kind: 'ok', order: body as unknown as LookupOrder }
  }
  if (status === 404) return { kind: 'not_found' }
  if (status === 429) return { kind: 'rate_limited', message: LOOKUP_BUSY_MESSAGE }
  return { kind: 'error', message: LOOKUP_ERROR_MESSAGE }
}

/** QR only while the order can still be paid: bank transfer, a QR from the server, status new/confirmed. */
export function showVietQr(o: { payment: PaymentMethod; status: OrderStatus | null; vietqrUrl?: string }): boolean {
  // status null: not looked up yet (or the lookup failed); right after ordering the order is unpaid, so show it.
  return o.payment === 'bank_transfer' && Boolean(o.vietqrUrl) && (o.status === null || awaitsPayment(o.status))
}
