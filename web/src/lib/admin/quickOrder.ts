/** Pure rules for the staff quick-order action (kept out of the 'use server' file so they are unit-testable). */

export const MAX_UNIT_PRICE = 1_000_000_000

export type QuickLineInput = { productId: string; qty: number; unitPrice?: number }
export type QuickProduct = { id: number; name: string; price?: number | null; contactForPrice?: boolean | null }
export type QuickLine = { product: number; nameSnapshot: string; unitPrice: number; qty: number }

export type Normalized = { ok: true; lines: Map<string, { qty: number; unitPrice?: number }> } | { ok: false; error: string }

/** Validates shape and merges duplicate products (qty summed, capped at 99; last client price wins). */
export function normalizeQuickLines(input: QuickLineInput[] | undefined): Normalized {
  const merged = new Map<string, { qty: number; unitPrice?: number }>()
  for (const l of input ?? []) {
    if (!Number.isInteger(l.qty) || l.qty < 1 || l.qty > 99 || !/^\d{1,9}$/.test(String(l.productId))) {
      return { ok: false, error: 'Số lượng phải từ 1 đến 99' }
    }
    if (l.unitPrice !== undefined && (!Number.isInteger(l.unitPrice) || l.unitPrice < 0 || l.unitPrice > MAX_UNIT_PRICE)) {
      return { ok: false, error: 'Đơn giá phải là số nguyên từ 0 đến 1.000.000.000' }
    }
    const id = String(l.productId)
    const prev = merged.get(id)
    merged.set(id, { qty: Math.min(99, (prev?.qty ?? 0) + l.qty), unitPrice: l.unitPrice ?? prev?.unitPrice })
  }
  if (merged.size === 0 || merged.size > 30) return { ok: false, error: 'Chưa chọn sản phẩm nào' }
  return { ok: true, lines: merged }
}

/**
 * Prices come from the DB. A client unit price is accepted ONLY for contact-for-price products
 * (which have no usable DB price) and rejected for every normally priced product.
 */
export function priceQuickLines(
  lines: Map<string, { qty: number; unitPrice?: number }>,
  byId: Map<string, QuickProduct>,
): { ok: true; lines: QuickLine[] } | { ok: false; error: string } {
  const out: QuickLine[] = []
  for (const [id, { qty, unitPrice }] of lines) {
    const p = byId.get(id)
    if (!p) return { ok: false, error: 'Có sản phẩm không còn tồn tại, hãy xóa khỏi đơn' }
    const contact = p.price == null || Boolean(p.contactForPrice)
    if (contact) {
      if (unitPrice === undefined) return { ok: false, error: `"${p.name}" là hàng liên hệ báo giá, hãy nhập đơn giá` }
      out.push({ product: p.id, nameSnapshot: p.name, unitPrice, qty })
    } else {
      if (unitPrice !== undefined) return { ok: false, error: `Giá của "${p.name}" do hệ thống quyết định, hãy tải lại trang` }
      out.push({ product: p.id, nameSnapshot: p.name, unitPrice: p.price as number, qty })
    }
  }
  return { ok: true, lines: out }
}
