export function normalizePhoneVN(input: string): string | null {
  let digits = input.replace(/\D/g, '')
  if (digits.startsWith('84')) digits = '0' + digits.slice(2)
  return /^0[35789]\d{8}$/.test(digits) ? digits : null
}

