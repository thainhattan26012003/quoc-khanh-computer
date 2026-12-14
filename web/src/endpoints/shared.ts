import type { PayloadRequest } from 'payload'
import type { ZodError } from 'zod'

import { buildVietQrUrl } from '@/lib/domain/vietqr'
import { awaitsPayment } from '@/lib/domain/orderStatus'
import type { OrderStatus, PaymentMethod } from '@/lib/domain/types'

export const json = (body: unknown, status = 200) => Response.json(body, { status })

export async function readJson(req: PayloadRequest): Promise<unknown> {
  try {
    return await req.json?.()
  } catch {
    return undefined
  }
}

export function fieldErrorsOf(e: ZodError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of e.issues) {
    const key = issue.path.join('.') || '_'
    out[key] ??= issue.message
  }
  return out
}

export type Bank = { bankId?: string | null; accountNo?: string | null; accountName?: string | null } | null | undefined

export function vietqrFor(bank: Bank, order: { payment: PaymentMethod; status: OrderStatus; total: number; code: string }): string | undefined {
  if (order.payment !== 'bank_transfer' || !awaitsPayment(order.status)) return undefined
  if (!bank?.bankId || !bank.accountNo || !bank.accountName) return undefined
  return buildVietQrUrl({ bankId: bank.bankId, accountNo: bank.accountNo, accountName: bank.accountName }, order.total, order.code)
}

export const TEN_MIN_AGO = () => new Date(Date.now() - 10 * 60 * 1000).toISOString()
