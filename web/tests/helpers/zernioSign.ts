import { createHmac } from 'node:crypto'

/** Tạo giá trị header `webhook-signature` (`v1,<base64>`) theo Standard Webhooks. `secret` dạng `whsec_<base64>`. */
export function zernioSign(i: { id: string; timestamp: string | number; rawBody: string; secret: string }): string {
  const key = Buffer.from(i.secret.replace(/^whsec_/, ''), 'base64')
  const sig = createHmac('sha256', key).update(`${i.id}.${i.timestamp}.${i.rawBody}`).digest('base64')
  return `v1,${sig}`
}
