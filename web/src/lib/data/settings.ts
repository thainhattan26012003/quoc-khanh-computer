import { cacheLife, cacheTag } from 'next/cache'

import { getPublicPayload } from './payload'

export type PublicSettings = {
  legalName: string
  brandName: string
  taxCode: string
  address: string
  hotline: string
  openingHours: string
  boCongThuongUrl: string
  zaloPhone: string
  zaloGreeting: string
  ownerDisplayName: string
  bank: { bankId: string; accountNo: string; accountName: string }
  installmentEnabled: boolean
  /** Hiện nút mở khung chat trên web (ô "Hiện khung chat trên web", mặc định tắt). */
  webChatEnabled: boolean
}

export type PolicyLink = { title: string; slug: string }

const s = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

export async function getSettings(): Promise<PublicSettings> {
  'use cache'
  cacheLife('max')
  cacheTag('settings')
  const payload = await getPublicPayload()
  const g = await payload.findGlobal({ slug: 'site-settings', depth: 0, overrideAccess: false })
  return {
    legalName: s(g.legalName),
    brandName: s(g.brandName),
    taxCode: s(g.taxCode),
    address: s(g.address),
    hotline: s(g.hotline),
    openingHours: s(g.openingHours),
    boCongThuongUrl: s(g.boCongThuongUrl),
    zaloPhone: s(g.zaloPhone),
    zaloGreeting: s(g.zaloGreeting) || 'Chào cửa hàng',
    ownerDisplayName: s(g.ownerDisplayName),
    bank: { bankId: s(g.bank?.bankId), accountNo: s(g.bank?.accountNo), accountName: s(g.bank?.accountName) },
    installmentEnabled: Boolean(g.installmentEnabled),
    webChatEnabled: g.webChatEnabled === true,
  }
}

/** Published policy pages for the footer. */
export async function getPolicyLinks(): Promise<PolicyLink[]> {
  'use cache'
  cacheLife('max')
  cacheTag('settings')
  const payload = await getPublicPayload()
  const r = await payload.find({
    collection: 'pages',
    sort: 'title',
    limit: 20,
    depth: 0,
    pagination: false,
    overrideAccess: false,
    select: { title: true, slug: true },
  })
  return r.docs.filter((d) => d.slug).map((d) => ({ title: d.title, slug: d.slug as string }))
}
