import type { Payload } from 'payload'

import { soTienBangChu } from '@/lib/domain/money'

import { vnDay, type VoucherType } from './voucherTypes'

export type PrintDoc = {
  title: string
  code: string
  /** dd/mm/yyyy, Vietnam time. */
  date: string
  status: 'draft' | 'posted' | 'cancelled'
  company: { legalName: string; taxCode: string; address: string }
  party: { label: string; name: string; address: string | null } | null
  reference: string | null
  description: string
  columns: 'value' | 'count'
  lines: { sku: string; name: string; unit: 'Cái'; qty: number; unitPrice: number; amount: number; systemQty?: number; diff?: number }[]
  total: number
  totalInWords: string
  signers: string[]
  /** Stocktake only: "HH:mm dd/mm/yyyy" in Vietnam time, once posted. */
  postedAt?: string | null
}

const IN_SIGNERS = ['Người lập phiếu', 'Người giao hàng', 'Thủ kho', 'Kế toán trưởng']
const OUT_SIGNERS = ['Người lập phiếu', 'Người nhận hàng', 'Thủ kho', 'Kế toán trưởng']
const COUNT_SIGNERS = ['Người kiểm kê', 'Thủ kho', 'Kế toán trưởng', 'Giám đốc']

/** Title, signers and columns of each printed form. */
export function printMeta(kind: VoucherType | 'order'): { title: string; signers: string[]; columns: 'value' | 'count' } {
  switch (kind) {
    case 'opening':
    case 'purchase':
    case 'customer_return':
      return { title: 'PHIẾU NHẬP KHO', signers: IN_SIGNERS, columns: 'value' }
    case 'purchase_return':
    case 'write_off':
    case 'order':
      return { title: 'PHIẾU XUẤT KHO', signers: OUT_SIGNERS, columns: 'value' }
    case 'stocktake':
      return { title: 'BIÊN BẢN KIỂM KÊ', signers: COUNT_SIGNERS, columns: 'count' }
  }
}

const dmy = (at: string | Date): string => {
  const [y, m, d] = vnDay(at).split('-')
  return `${d}/${m}/${y}`
}

const hm = (at: string): string => {
  const t = new Date(Date.parse(at) + 7 * 3600_000).toISOString()
  return `${t.slice(11, 16)} ${dmy(at)}`
}

const idOf = (v: unknown): number | null => {
  if (typeof v === 'number') return v
  if (v && typeof v === 'object' && typeof (v as { id?: unknown }).id === 'number') return (v as { id: number }).id
  return null
}
const obj = <T extends object>(v: unknown): T | null => (v && typeof v === 'object' ? (v as T) : null)
const text = (v: unknown): string => (typeof v === 'string' ? v : '')

type ProductLite = { id: number; sku?: string | null; name?: string | null; stockQty?: number | null }

export async function company(payload: Payload): Promise<PrintDoc['company']> {
  const s = await payload.findGlobal({ slug: 'site-settings', depth: 0, overrideAccess: true })
  return {
    legalName: text(s.legalName) || text(s.brandName) || 'Quốc Khánh Computer',
    taxCode: text(s.taxCode),
    address: text(s.address),
  }
}

async function productsById(payload: Payload, ids: number[]): Promise<Map<number, ProductLite>> {
  if (!ids.length) return new Map()
  const { docs } = await payload.find({ collection: 'products', where: { id: { in: ids } }, depth: 0, pagination: false, overrideAccess: true })
  return new Map((docs as ProductLite[]).map((p) => [p.id, p]))
}

type Move = {
  id: number
  product: unknown
  qtyChange?: number | null
  targetQty?: number | null
  valueChange?: number | null
  unitCost?: number | null
  qtyAfter?: number | null
}

const rounded = (n: number) => Math.round(n)

function docOf(p: Omit<PrintDoc, 'totalInWords' | 'total'> & { total: number }): PrintDoc {
  return { ...p, totalInWords: p.columns === 'value' ? soTienBangChu(p.total) : '' }
}

/** The printable form of a voucher, or null when there is no such voucher. */
export async function voucherPrint(payload: Payload, id: number): Promise<PrintDoc | null> {
  const voucher = await payload
    .findByID({ collection: 'inventory-vouchers', id, depth: 1, overrideAccess: true })
    .catch(() => null)
  if (!voucher) return null

  const type = voucher.type as VoucherType
  const meta = printMeta(type)
  const status = voucher.status as PrintDoc['status']
  const supplier = obj<{ name?: string; address?: string | null }>(voucher.supplier)
  const order = obj<{ code?: string; customerName?: string; address?: string | null }>(voucher.order)
  const source = obj<{ code?: string }>(voucher.sourceVoucher)
  const vLines = (voucher.lines ?? []) as { product: unknown; qty?: number | null; unitCost?: number | null }[]

  const lines: PrintDoc['lines'] = []
  if (status === 'draft') {
    // A draft has no ledger rows: lines come from the voucher itself, a count against the live stock.
    for (const l of vLines) {
      const p = obj<ProductLite>(l.product)
      const qty = l.qty ?? 0
      const base = { sku: text(p?.sku), name: text(p?.name), unit: 'Cái' as const, qty }
      if (type === 'stocktake') {
        const systemQty = p?.stockQty ?? 0
        lines.push({ ...base, unitPrice: 0, amount: 0, systemQty, diff: qty - systemQty })
      } else {
        const unitPrice = l.unitCost ?? 0
        lines.push({ ...base, unitPrice, amount: rounded(qty * unitPrice) })
      }
    }
  } else {
    // Posted or cancelled: the original ledger rows (a cancelled voucher's were struck through, not deleted).
    const { docs } = await payload.find({
      collection: 'stock-movements',
      where: { and: [{ voucher: { equals: id } }, { reverses: { exists: false } }] },
      depth: 0,
      pagination: false,
      sort: 'id',
      overrideAccess: true,
    })
    const moves = docs as unknown as Move[]
    const products = await productsById(payload, moves.map((m) => idOf(m.product)).filter((x): x is number => x !== null))
    const rank = new Map(vLines.map((l, i) => [idOf(l.product), i]))
    const lineQty = new Map(vLines.map((l) => [idOf(l.product), l.qty ?? 0]))
    moves.sort((a, b) => (rank.get(idOf(a.product)) ?? 1e9) - (rank.get(idOf(b.product)) ?? 1e9) || a.id - b.id)
    for (const m of moves) {
      const pid = idOf(m.product)
      const p = pid === null ? undefined : products.get(pid)
      const change = m.qtyChange ?? 0
      const base = { sku: text(p?.sku), name: text(p?.name), unit: 'Cái' as const }
      if (type === 'stocktake') {
        const qty = m.targetQty ?? m.qtyAfter ?? lineQty.get(pid) ?? 0
        lines.push({ ...base, qty, unitPrice: 0, amount: 0, systemQty: (m.qtyAfter ?? qty) - change, diff: change })
      } else if (type === 'opening') {
        // An opening voucher states the stock, not the difference: print the stated quantity.
        const qty = m.targetQty ?? lineQty.get(pid) ?? Math.abs(change)
        const unitPrice = m.unitCost ?? 0
        lines.push({ ...base, qty, unitPrice, amount: rounded(qty * unitPrice) })
      } else {
        const qty = Math.abs(change)
        const amount = rounded(Math.abs(m.valueChange ?? 0))
        lines.push({ ...base, qty, unitPrice: m.unitCost ?? (qty ? rounded(amount / qty) : 0), amount })
      }
    }
  }

  const refs: string[] = []
  if ((type === 'purchase' || type === 'purchase_return') && voucher.invoiceNo) {
    const symbol = voucher.invoiceSymbol ? ` ${voucher.invoiceSymbol}` : ''
    const date = voucher.invoiceDate ? ` ngày ${dmy(voucher.invoiceDate)}` : ''
    refs.push(`Theo hóa đơn${symbol} số ${voucher.invoiceNo}${date}`)
  }
  if (type === 'customer_return' && order?.code) refs.push(`Theo đơn ${order.code}`)
  if (type === 'purchase_return' && source?.code) refs.push(`Phiếu nhập gốc ${source.code}`)

  const reason = text(voucher.reason).trim()
  const BASE: Record<VoucherType, string> = {
    opening: 'Tồn đầu kỳ',
    purchase: 'Nhập mua hàng',
    purchase_return: 'Trả lại hàng mua',
    customer_return: 'Nhập lại hàng khách trả',
    write_off: 'Xuất hủy',
    stocktake: 'Kiểm kê kho',
  }
  const description = type === 'write_off' ? reason || BASE.write_off : reason ? `${BASE[type]}: ${reason}` : BASE[type]

  let party: PrintDoc['party'] = null
  if (type === 'purchase' || type === 'purchase_return') {
    party = supplier?.name ? { label: 'Nhà cung cấp', name: supplier.name, address: supplier.address ?? null } : null
  } else if (type === 'customer_return') {
    party = order?.customerName ? { label: 'Khách hàng', name: order.customerName, address: order.address ?? null } : null
  }

  return docOf({
    title: meta.title,
    code: text(voucher.code) || `Nháp #${id}`,
    date: dmy(voucher.docDate ?? voucher.createdAt),
    status,
    company: await company(payload),
    party,
    reference: refs.length ? refs.join('; ') : null,
    description,
    columns: meta.columns,
    lines,
    total: lines.reduce((s, l) => s + l.amount, 0),
    signers: meta.signers,
    postedAt: type === 'stocktake' && voucher.postedAt ? hm(voucher.postedAt) : null,
  })
}

type SlipLine = { product?: unknown; nameSnapshot?: string | null; qty?: number | null }

/**
 * Order slip lines at cost. The amounts come from the ledger: a product's sale value is split over its lines by
 * quantity, the last line taking the rounding, so the slip total is the ledger's (3 units costing 1.000.000 print
 * 1.000.000, not 3 × 333.333). The unit price is that amount over the quantity, rounded for display.
 */
export function orderSlipLines(oLines: SlipLine[], cost: Map<number, { qty: number; value: number }>, products: Map<number, ProductLite>): PrintDoc['lines'] {
  const left = new Map([...cost].map(([pid, c]) => [pid, { ...c }]))
  const remaining = new Map<number, number>()
  for (const l of oLines) {
    const pid = idOf(l.product)
    if (pid !== null) remaining.set(pid, (remaining.get(pid) ?? 0) + (l.qty ?? 0))
  }
  return oLines.map((l) => {
    const pid = idOf(l.product)
    const p = pid === null ? undefined : products.get(pid)
    const qty = l.qty ?? 0
    const c = pid === null ? undefined : left.get(pid)
    let amount = 0
    if (pid !== null && c && c.qty > 0) {
      const rest = remaining.get(pid) ?? 0
      // The last line of a product whose lines add up to what was sold takes what is left of the value.
      amount = rest === qty && c.qty === qty ? c.value : rounded((qty * c.value) / c.qty)
      left.set(pid, { qty: c.qty - qty, value: c.value - amount })
      remaining.set(pid, rest - qty)
    }
    return { sku: text(p?.sku), name: text(l.nameSnapshot) || text(p?.name), unit: 'Cái' as const, qty, unitPrice: qty ? rounded(amount / qty) : 0, amount }
  })
}

/** The stock-issue slip of an order, priced at cost, or null when there is no such order. */
export async function orderPrint(payload: Payload, code: string): Promise<PrintDoc | null> {
  const { docs } = await payload.find({ collection: 'orders', where: { code: { equals: code } }, limit: 1, depth: 0, overrideAccess: true })
  const order = docs[0]
  if (!order) return null

  const oLines = (order.lines ?? []) as SlipLine[]
  const { docs: sales } = await payload.find({
    collection: 'stock-movements',
    where: { and: [{ order: { equals: order.id } }, { reason: { equals: 'sale' } }] },
    depth: 0,
    pagination: false,
    overrideAccess: true,
  })
  const cost = new Map<number, { qty: number; value: number }>()
  for (const m of sales as unknown as (Move & { cancelled?: boolean | null })[]) {
    const pid = idOf(m.product)
    if (pid === null || m.cancelled) continue
    const c = cost.get(pid) ?? { qty: 0, value: 0 }
    c.qty -= m.qtyChange ?? 0
    c.value -= m.valueChange ?? 0
    cost.set(pid, c)
  }
  const products = await productsById(payload, oLines.map((l) => idOf(l.product)).filter((x): x is number => x !== null))

  const meta = printMeta('order')
  const lines = orderSlipLines(oLines, cost, products)

  const status: PrintDoc['status'] = order.status === 'new' ? 'draft' : order.status === 'cancelled' ? 'cancelled' : 'posted'
  return docOf({
    title: meta.title,
    code: order.code,
    // Stock left when the order was confirmed (the sale's ledger instant), not when it was keyed in.
    date: dmy(order.confirmedAt ?? order.createdAt),
    status,
    company: await company(payload),
    party: { label: 'Khách hàng', name: order.customerName, address: text(order.address) || null },
    reference: null,
    description: `Xuất bán theo đơn ${order.code}`,
    columns: meta.columns,
    lines,
    total: lines.reduce((s, l) => s + l.amount, 0),
    signers: meta.signers,
  })
}
