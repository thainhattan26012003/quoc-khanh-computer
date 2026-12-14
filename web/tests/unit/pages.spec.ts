import { describe, expect, it } from 'vitest'

import { SAMPLE_PAGES, SAMPLE_POSTS } from '@/lib/sample/content'
import { absoluteUrl, mapsDirectionsUrl, splitSpecs } from '@/lib/domain/pages'
import {
  BUDGET_CHIPS,
  buildInquiryZaloText,
  mapInquiryResponse,
  parseBudget,
  validateBudget,
  validateItems,
} from '@/lib/inquiry'

describe('mapsDirectionsUrl', () => {
  it('encodes the address into a Google Maps search URL', () => {
    expect(mapsDirectionsUrl('12 Hải Phòng, Hải Châu, Đà Nẵng')).toBe(
      'https://www.google.com/maps/search/?api=1&query=12%20H%E1%BA%A3i%20Ph%C3%B2ng%2C%20H%E1%BA%A3i%20Ch%C3%A2u%2C%20%C4%90%C3%A0%20N%E1%BA%B5ng',
    )
  })
  it('returns null for an empty address', () => {
    expect(mapsDirectionsUrl('')).toBeNull()
    expect(mapsDirectionsUrl('   ')).toBeNull()
  })
})

describe('absoluteUrl', () => {
  it('joins base and path without double slashes', () => {
    expect(absoluteUrl('/laptop', 'https://x.vn/')).toBe('https://x.vn/laptop')
    expect(absoluteUrl('/', 'https://x.vn')).toBe('https://x.vn/')
  })
  it('falls back to localhost', () => {
    expect(absoluteUrl('/a', undefined)).toBe('http://localhost:3000/a')
    expect(absoluteUrl('/a', '')).toBe('http://localhost:3000/a')
  })
})

describe('splitSpecs', () => {
  it('returns the first three specs', () => {
    expect(splitSpecs('i5-12400F · RTX 3050 · 16GB · 512GB SSD')).toEqual(['i5-12400F', 'RTX 3050', '16GB'])
  })
  it('handles short and empty', () => {
    expect(splitSpecs('A · B')).toEqual(['A', 'B'])
    expect(splitSpecs('')).toEqual([])
  })
})

describe('inquiry helpers', () => {
  it('has the four quick budget chips', () => {
    expect(BUDGET_CHIPS).toEqual([10_000_000, 15_000_000, 20_000_000, 30_000_000])
  })
  it('parseBudget reads digits only', () => {
    expect(parseBudget('15.000.000')).toBe(15_000_000)
    expect(parseBudget(' 15000000đ ')).toBe(15_000_000)
    expect(parseBudget('')).toBeNull()
    expect(parseBudget('abc')).toBeNull()
  })
  it('validateBudget', () => {
    expect(validateBudget('')).toMatch(/ngân sách/i)
    expect(validateBudget('500')).toMatch(/1\.000\.000/)
    expect(validateBudget('15000000')).toBeNull()
  })
  it('validateItems', () => {
    expect(validateItems('  ')).toMatch(/Vui lòng/)
    expect(validateItems('x'.repeat(1001))).toMatch(/1000/)
    expect(validateItems('10 laptop')).toBeNull()
  })
  it('builds the Zalo text from the request', () => {
    expect(buildInquiryZaloText({ budget: 15_000_000, needs: 'Chơi game' })).toBe('Em cần build PC ngân sách 15.000.000₫: Chơi game')
    expect(buildInquiryZaloText({ budget: 15_000_000, needs: '  ' })).toBe('Em cần build PC ngân sách 15.000.000₫.')
  })
  it('maps responses', () => {
    expect(mapInquiryResponse(201, { ok: true })).toEqual({ kind: 'ok' })
    expect(mapInquiryResponse(400, { fieldErrors: { phone: 'Số điện thoại không hợp lệ' } })).toEqual({
      kind: 'invalid',
      fieldErrors: { phone: 'Số điện thoại không hợp lệ' },
    })
    expect(mapInquiryResponse(429, { error: 'rate_limited' })).toMatchObject({ kind: 'error' })
    expect(mapInquiryResponse(0, null)).toMatchObject({ kind: 'error' })
    expect(mapInquiryResponse(500, null)).toMatchObject({ kind: 'error' })
  })
})

describe('sample content states no unsourced shop policy', () => {
  const units = (blocks: { t: string; text?: string; items?: string[] }[]) =>
    blocks.flatMap((b) => (b.t === 'ul' ? (b.items ?? []) : b.t === 'p' ? [b.text ?? ''] : []))

  it('posts give general advice and never speak for the shop', () => {
    for (const p of SAMPLE_POSTS) expect(units(p.blocks).join(' ')).not.toMatch(/cửa hàng|bảo hành \d|miễn phí/i)
  })

  // Only the intro line and the facts the brief gives (delivery area, what the site stores) may appear outside a marker.
  const ALLOWED = [
    'Trang này là mẫu cấu trúc',
    'Họ tên, số điện thoại, địa chỉ giao hàng',
    'Xử lý đơn hàng và yêu cầu mà khách gửi trên website.',
    'Giao và lắp đặt tận nơi trong nội thành Đà Nẵng.',
  ]
  it('every policy statement outside the allowed facts sits inside a [cần điền: …] marker', () => {
    expect(SAMPLE_PAGES.map((p) => p.slug)).toEqual(['bao-hanh', 'doi-tra', 'giao-hang', 'bao-mat'])
    for (const page of SAMPLE_PAGES) {
      for (const u of units(page.blocks)) {
        if (u.includes('[cần điền:') || ALLOWED.some((a) => u.startsWith(a))) continue
        throw new Error(`${page.slug}: unmarked statement: ${u}`)
      }
    }
  })
})
