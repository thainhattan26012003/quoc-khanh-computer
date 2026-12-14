export function buildVietQrUrl(
  b: { bankId: string; accountNo: string; accountName: string },
  amount: number,
  addInfo: string,
): string {
  const qs = `amount=${amount}&addInfo=${encodeURIComponent(addInfo)}&accountName=${encodeURIComponent(b.accountName)}`
  return `https://img.vietqr.io/image/${encodeURIComponent(b.bankId)}-${encodeURIComponent(b.accountNo)}-compact2.png?${qs}`
}
