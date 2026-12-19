import type { PayloadRequest } from 'payload'

import { roundVnd } from './valuation'
import { vnDay } from './voucherTypes'

/** One row of the default VAT table in site settings: `rate` applies from Vietnam day `from` (`YYYY-MM-DD`). */
export type VatRow = { from: string; rate: number }

/** Rates a product or a table row may hold. */
export const VAT_RATES = [0, 5, 8, 10] as const

/** Rate before the table's first row, or when the table is empty: the standard rate (Luật Thuế GTGT). */
const STANDARD_RATE = 10

/** The rate of the row with the latest `from` on or before the Vietnam day of `at`. */
export function vatRateOn(rows: VatRow[], at: Date): number {
  const day = vnDay(at)
  let best: { from: string; rate: number } | undefined
  for (const r of rows) {
    const from = vnDay(r.from)
    if (from <= day && (!best || from > best.from)) best = { from, rate: r.rate }
  }
  return best ? best.rate : STANDARD_RATE
}

/** The `vatRates` array as Payload returns it (ISO `from`, possibly incomplete rows) → table rows. */
export function vatRowsOf(rows: { from?: string | null; rate?: number | null }[] | null | undefined): VatRow[] {
  return (rows ?? []).flatMap((r) => (r.from && typeof r.rate === 'number' ? [{ from: vnDay(r.from), rate: r.rate }] : []))
}

/** Reads the table inside `req`'s transaction. Server-side: the field is staff-only for public reads. */
export async function readVatRows(req: PayloadRequest): Promise<VatRow[]> {
  const settings = await req.payload.findGlobal({ slug: 'site-settings', depth: 0, req, overrideAccess: true })
  return vatRowsOf(settings.vatRates)
}

export const validateVatRate = (v: number | null | undefined): true | string =>
  v == null || (VAT_RATES as readonly number[]).includes(v) ? true : 'Chỉ nhận 0, 5, 8 hoặc 10'

/** Giá chưa VAT từ giá đã gồm VAT. Hóa đơn bán (phần 3) phải làm tròn đúng cách này. */
export const exVat = (gross: number, rate: number): number => roundVnd((gross * 100) / (100 + rate))
