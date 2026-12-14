export function computeTotals(lines: { unitPrice: number; qty: number }[]): {
  subtotal: number
  total: number
} {
  const subtotal = lines.reduce((sum, l) => sum + l.unitPrice * l.qty, 0)
  // Đợt 1: phí ship báo sau, nên total === subtotal.
  return { subtotal, total: subtotal }
}
