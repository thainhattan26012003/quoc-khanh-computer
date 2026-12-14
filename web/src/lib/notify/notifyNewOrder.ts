import type { Payload } from 'payload'

import { formatVnd } from '@/lib/domain/money'
import type { PaymentMethod } from '@/lib/domain/types'
import { buildZaloOrderText } from '@/lib/domain/zaloText'
import { sendEmail } from './email'
import { sendZaloBot } from './zaloBot'

export type NotifyStatus = 'zalo_ok' | 'email_only' | 'failed'

export type NotifyOrder = {
  id: number | string
  code: string
  total: number
  payment: PaymentMethod
  customerName: string
  phone: string
  lines: { nameSnapshot: string; qty: number; unitPrice: number }[]
}
export type NotifySettings = { zaloGreeting?: string | null; notifyEmail?: string | null }

export function siteHost(): string {
  try {
    return new URL(process.env.NEXT_PUBLIC_SITE_URL ?? '').hostname || 'quockhanhcomputer.vn'
  } catch {
    return 'quockhanhcomputer.vn'
  }
}

type PayloadLike = Pick<Payload, 'sendEmail' | 'update'>

async function deliver(
  subject: string,
  text: string,
  settings: NotifySettings,
  payload: PayloadLike,
): Promise<NotifyStatus> {
  const [zalo, email] = await Promise.all([
    sendZaloBot(text).catch(() => ({ ok: false })),
    sendEmail(subject, text, { payload, to: settings.notifyEmail }).catch(() => ({ ok: false })),
  ])
  return zalo.ok ? 'zalo_ok' : email.ok ? 'email_only' : 'failed'
}

/** Call only after the order's transaction committed (checkout endpoint). Never throws. */
export async function notifyNewOrder(
  order: NotifyOrder,
  settings: NotifySettings,
  payload: PayloadLike,
): Promise<NotifyStatus> {
  let status: NotifyStatus = 'failed'
  try {
    const text = buildZaloOrderText(
      {
        code: order.code,
        total: order.total,
        payment: order.payment,
        customerName: order.customerName,
        phone: order.phone,
        lines: order.lines.map((l) => ({ name: l.nameSnapshot, qty: l.qty, unitPrice: l.unitPrice })),
      },
      settings.zaloGreeting || 'Chào cửa hàng',
      siteHost(),
    )
    status = await deliver(`Đơn mới #${order.code} – ${formatVnd(order.total)}`, text, settings, payload)
  } catch {
    status = 'failed'
  }
  try {
    await payload.update({
      collection: 'orders',
      id: order.id,
      data: { notifyStatus: status },
      overrideAccess: true,
      depth: 0,
    })
  } catch {
    // The order exists; a missing status flag must not fail the request.
  }
  return status
}

export async function notifyNewInquiry(
  inquiry: { id: number | string; type: 'build' | 'quote'; customerName: string; phone: string; budget?: number | null; needs?: string | null; items?: string | null },
  settings: NotifySettings,
  payload: PayloadLike,
): Promise<NotifyStatus> {
  let status: NotifyStatus = 'failed'
  try {
    const label = inquiry.type === 'build' ? 'build PC' : 'báo giá'
    const text = [
      `Yêu cầu ${label} từ ${inquiry.customerName} · SĐT: ${inquiry.phone}`,
      inquiry.budget ? `Ngân sách: ${formatVnd(inquiry.budget)}` : null,
      inquiry.needs ? `Nhu cầu: ${inquiry.needs}` : null,
      inquiry.items ? `Sản phẩm: ${inquiry.items}` : null,
    ]
      .filter(Boolean)
      .join('\n')
    status = await deliver(`Yêu cầu ${label} từ ${inquiry.customerName} – ${inquiry.phone}`, text, settings, payload)
  } catch {
    status = 'failed'
  }
  try {
    await payload.update({
      collection: 'inquiries',
      id: inquiry.id,
      data: { notifyStatus: status },
      overrideAccess: true,
      depth: 0,
    })
  } catch {
    // see notifyNewOrder
  }
  return status
}
