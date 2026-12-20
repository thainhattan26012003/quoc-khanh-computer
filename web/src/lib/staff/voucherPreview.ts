import { sql } from '@payloadcms/db-postgres/drizzle'
import type { PayloadRequest } from 'payload'

import { dbOf, readLockedDay } from '@/lib/inventory/ledger'
import { roundVnd } from '@/lib/inventory/valuation'
import { VOUCHER_TYPES, vnDay, voucherProblems, type VoucherType } from '@/lib/inventory/voucherTypes'

/**
 * Xem trước ghi sổ cho hộp thoại xác nhận (kế hoạch mục 5.3). Ước tính từ tồn hiện tại: in → +qty; out → −qty;
 * set → qty − tồn. Quyết định cuối cùng vẫn là endpoint `/post` (tồn tại đúng vị trí của phiếu trên sổ, khóa sổ…).
 */
export type VoucherPreview = {
  /** Có vấn đề thì không cho ghi sổ. */
  problems: string[]
  /** Ngày chứng từ trước hôm nay (giờ Việt Nam): giá vốn các lần xuất sau ngày đó sẽ được tính lại. */
  backdated: boolean
  lines: { productId: number; sku: string; name: string; before: number; change: number; after: number; valueChange: number | null }[]
  totals: { products: number; qtyIn: number; qtyOut: number; valueChange: number | null }
}

type Ref = number | { id: number } | null | undefined
type Line = { product: number; qty: number | null; unitCost: number | null }

const idOf = (ref: Ref): number | null => (ref == null ? null : typeof ref === 'object' ? ref.id : ref)
const dmy = (day: string) => day.split('-').reverse().join('/')

/**
 * Phiếu trả nhà cung cấp để trống đơn giá thì lúc ghi sổ lấy giá của phiếu nhập gốc (vouchers.ts `fillReturnCosts`):
 * xem trước điền giống vậy để không báo "thiếu đơn giá" oan. Phiếu gốc không hợp lệ thì để nguyên, /post sẽ báo.
 */
async function fillReturnCosts(req: PayloadRequest, sourceId: number | null, lines: Line[]) {
  if (sourceId === null || lines.every((l) => l.unitCost !== null)) return
  const found = await req.payload.find({
    collection: 'inventory-vouchers',
    where: { id: { equals: sourceId } },
    limit: 1,
    pagination: false,
    depth: 0,
    req,
    overrideAccess: true,
  })
  const source = found.docs[0]
  if (!source || source.type !== 'purchase' || source.status !== 'posted') return
  const costOf = new Map((source.lines ?? []).map((l) => [idOf(l.product as Ref), l.unitCost ?? null]))
  for (const l of lines) if (l.unitCost === null) l.unitCost = costOf.get(l.product) ?? null
}

/**
 * Xem trước ghi sổ phiếu `id`; null khi không có phiếu đó. Vấn đề gồm: phiếu không còn là nháp, `voucherProblems`,
 * ngày sau hôm nay, ngày trong kỳ đã khóa sổ, và (TL, XH) dòng xuất nhiều hơn tồn hiện tại.
 * Đọc bằng overrideAccess và SQL: chỉ gọi sau khi đã kiểm người dùng đăng nhập.
 */
export async function previewVoucher(req: PayloadRequest, id: number): Promise<VoucherPreview | null> {
  const found = await req.payload.find({
    collection: 'inventory-vouchers',
    where: { id: { equals: id } },
    limit: 1,
    pagination: false,
    depth: 0,
    req,
    overrideAccess: true,
  })
  const v = found.docs[0]
  if (!v) return null

  const type = v.type as VoucherType
  const { direction } = VOUCHER_TYPES[type]
  const lines: Line[] = (v.lines ?? []).flatMap((l) => {
    const product = idOf(l.product as Ref)
    return product === null ? [] : [{ product, qty: l.qty ?? null, unitCost: l.unitCost ?? null }]
  })
  if (type === 'purchase_return') await fillReturnCosts(req, idOf(v.sourceVoucher as Ref), lines)

  const productIds = [...new Set(lines.map((l) => l.product))]
  const db = await dbOf(req)
  const [products, locked] = await Promise.all([
    productIds.length
      ? db.execute(sql`SELECT id, sku, name, stock_qty, stock_value, avg_cost FROM products WHERE id IN ${productIds}`)
      : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
    readLockedDay(req),
  ])
  const productOf = new Map(products.rows.map((p) => [Number(p.id), p]))

  const problems: string[] = []
  if (v.status !== 'draft') problems.push(v.status === 'cancelled' ? 'Phiếu đã hủy' : 'Phiếu đã ghi sổ')
  problems.push(
    ...voucherProblems({ type, supplier: idOf(v.supplier as Ref), order: idOf(v.order as Ref), reason: v.reason, lines }),
  )
  const day = vnDay(v.docDate)
  const today = vnDay(new Date())
  if (day > today) problems.push('Ngày chứng từ không được sau hôm nay')
  if (locked && day <= locked) problems.push(`Ngày chứng từ nằm trong kỳ đã khóa sổ (đến ${dmy(locked)})`)

  const out: VoucherPreview['lines'] = lines.map((l, i) => {
    const p = productOf.get(l.product)
    const before = Number(p?.stock_qty ?? 0)
    const stockValue = Number(p?.stock_value ?? 0)
    const avgCost = Number(p?.avg_cost ?? 0)
    const qty = l.qty ?? 0
    const change = direction === 'in' ? qty : direction === 'out' ? 0 - qty : qty - before
    const after = before + change
    if (direction === 'out' && qty > before) problems.push(`Dòng ${i + 1}: xuất ${qty}, chỉ còn ${before}`)

    // Như chuỗi giá vốn (valuation.ts): DK đặt giá trị = SL × đơn giá; NM, TL theo đơn giá trên phiếu; XH, KK theo
    // bình quân hiện tại (về đúng 0 thì giá trị về 0); KT theo giá vốn lúc bán của đơn gốc, chỉ biết khi ghi sổ.
    let valueChange: number | null
    if (type === 'customer_return') valueChange = null
    else if (type === 'opening') valueChange = l.unitCost === null ? null : roundVnd(qty * l.unitCost) - stockValue
    else if (type === 'purchase' || type === 'purchase_return') valueChange = l.unitCost === null ? null : roundVnd(change * l.unitCost)
    else if (after === 0) valueChange = 0 - stockValue
    else valueChange = roundVnd(before > 0 ? (change * stockValue) / before : change * avgCost)

    return { productId: l.product, sku: String(p?.sku ?? ''), name: String(p?.name ?? ''), before, change, after, valueChange }
  })

  const values = out.map((l) => l.valueChange)
  return {
    problems,
    backdated: day < today,
    lines: out,
    totals: {
      products: productIds.length,
      qtyIn: out.reduce((s, l) => s + Math.max(l.change, 0), 0),
      qtyOut: out.reduce((s, l) => s + Math.max(0 - l.change, 0), 0),
      valueChange: values.some((x) => x === null) ? null : values.reduce<number>((s, x) => s + (x as number), 0),
    },
  }
}
