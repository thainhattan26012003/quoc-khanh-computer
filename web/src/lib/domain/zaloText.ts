import { formatVnd } from './money'
import { normalizePhoneVN } from './phone'
import type { OrderSummary, PaymentMethod } from './types'

const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  cod: 'Tiền mặt khi nhận hàng',
  bank_transfer: 'Chuyển khoản',
}

export function buildZaloOrderText(o: OrderSummary, greeting: string, siteHost: string): string {
  const lines = o.lines.map((l) =>
    l.unitPrice === 0
      ? `- ${l.qty} x ${l.name}: báo giá sau`
      : `- ${l.qty} x ${l.name}: ${formatVnd(l.qty * l.unitPrice)}`,
  )
  return [
    `${greeting}, em vừa đặt đơn #${o.code} trên ${siteHost}:`,
    ...lines,
    `Tổng: ${formatVnd(o.total)} (chưa gồm phí ship nếu có)`,
    `Thanh toán: ${PAYMENT_LABEL[o.payment]}`,
    `Tên: ${o.customerName} · SĐT: ${o.phone}`,
  ].join('\n')
}

export function buildZaloProductText(p: { name: string; price: number | null; url: string }): string {
  const head = p.price === null ? `Em quan tâm: ${p.name} (liên hệ báo giá)` : `Em quan tâm: ${p.name} - ${formatVnd(p.price)}`
  return `${head}\n${p.url}`
}

export function zaloChatUrl(phone: string): string {
  const n = normalizePhoneVN(phone)
  if (!n) throw new Error('Số Zalo không hợp lệ')
  return `https://zalo.me/${n}`
}
