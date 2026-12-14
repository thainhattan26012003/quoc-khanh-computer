export function formatVnd(n: number): string {
  const r = Math.round(Math.abs(n))
  const grouped = String(r).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${n < 0 && r !== 0 ? '-' : ''}${grouped}₫`
}
