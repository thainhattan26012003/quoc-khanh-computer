const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function generateOrderCode(now: Date, rand: () => number): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  let suffix = ''
  for (let i = 0; i < 4; i++) {
    const idx = Math.min(ALPHABET.length - 1, Math.floor(rand() * ALPHABET.length))
    suffix += ALPHABET[idx]
  }
  return `QK${get('year')}${get('month')}${get('day')}-${suffix}`
}
