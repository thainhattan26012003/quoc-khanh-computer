/** Google Maps search link for the shop address; null when no address is set. */
export function mapsDirectionsUrl(address: string): string | null {
  const a = address.trim()
  if (!a) return null
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}`
}

/** Absolute URL for sitemaps and metadata; base defaults to the local dev server. */
export function absoluteUrl(path: string, base: string | undefined | null): string {
  const b = (base ?? '').trim().replace(/\/+$/, '') || 'http://localhost:3000'
  return `${b}${path.startsWith('/') ? path : `/${path}`}`
}

/** The first `n` specs of a "a · b · c" short-spec line. */
export function splitSpecs(shortSpecs: string, n = 3): string[] {
  return shortSpecs
    .split('·')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, n)
}

/** dd/mm/yyyy in Vietnam time. */
export function formatDateVi(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' })
}
