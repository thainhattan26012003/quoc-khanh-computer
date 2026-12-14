import type { Payload } from 'payload'

export type LaunchCheck = { code: 0 | 1; problems: string[] }

/** Pre-launch gate: no sample data left, site settings and notification env complete, SHOW_SAMPLE off. */
export async function runCheckLaunch(payload: Payload): Promise<LaunchCheck> {
  const problems: string[] = []

  const counts: [string, 'products' | 'posts' | 'pages'][] = [
    ['sản phẩm', 'products'],
    ['bài viết', 'posts'],
    ['trang', 'pages'],
  ]
  for (const [label, collection] of counts) {
    const n = (await payload.count({ collection, where: { isSample: { equals: true } }, overrideAccess: true })).totalDocs
    if (n > 0) problems.push(`Còn ${n} ${label} mẫu (chạy pnpm purge:sample)`)
  }

  const s = await payload.findGlobal({ slug: 'site-settings', depth: 0, overrideAccess: true })
  const need: [string, unknown][] = [
    ['taxCode', s.taxCode],
    ['zaloPhone', s.zaloPhone],
    ['address', s.address],
    ['bank.bankId', s.bank?.bankId],
    ['bank.accountNo', s.bank?.accountNo],
    ['bank.accountName', s.bank?.accountName],
    ['notifyEmail', s.notifyEmail],
  ]
  for (const [key, v] of need) {
    if (typeof v !== 'string' || !v.trim()) problems.push(`Thiếu cài đặt site-settings: ${key}`)
  }

  // Presence only: values (tokens) are never printed.
  for (const key of ['ZALO_BOT_TOKEN', 'ZALO_BOT_CHAT_ID']) {
    if (!process.env[key]?.trim()) problems.push(`Thiếu biến môi trường ${key}`)
  }
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  if (!siteUrl) problems.push('Thiếu biến môi trường NEXT_PUBLIC_SITE_URL')
  else if (!/^https?:\/\/[^\s/]+/i.test(siteUrl)) problems.push('NEXT_PUBLIC_SITE_URL phải là địa chỉ tuyệt đối http(s)')

  if (process.env.SHOW_SAMPLE === '1') problems.push('SHOW_SAMPLE=1: phải tắt trước khi ra mắt')

  return { code: problems.length ? 1 : 0, problems }
}
