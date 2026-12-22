import { describe, expect, it } from 'vitest'

import { splitSiteLinks, type ReplyPart } from '@/components/store/chat/links'

const SITE = 'https://shop.vn'
const joined = (parts: ReplyPart[]) => parts.map((p) => (p.kind === 'link' ? p.href : p.text)).join('')

describe('splitSiteLinks', () => {
  it('chỉ link của cửa hàng thành link, link ngoài giữ là chữ', () => {
    const text = 'Dạ có ạ: https://shop.vn/san-pham/g304 và https://example.com/x nhé'
    expect(splitSiteLinks(text, SITE)).toEqual([
      { kind: 'text', text: 'Dạ có ạ: ' },
      { kind: 'link', href: 'https://shop.vn/san-pham/g304' },
      { kind: 'text', text: ' và https://example.com/x nhé' },
    ])
  })

  it('dấu câu ngay sau link không thuộc link', () => {
    for (const end of ['.', ',', '!', '?', '…', ':', ';', '...'])
      expect(splitSiteLinks(`Xem https://shop.vn/san-pham/a${end}`, SITE)[1], end).toEqual({ kind: 'link', href: 'https://shop.vn/san-pham/a' })
    expect(splitSiteLinks('(xem https://shop.vn/san-pham/a)', SITE)[1]).toEqual({ kind: 'link', href: 'https://shop.vn/san-pham/a' })
    expect(splitSiteLinks('https://shop.vn/tim-kiem?q=ram(16gb)', SITE)).toEqual([{ kind: 'link', href: 'https://shop.vn/tim-kiem?q=ram(16gb)' }])
  })

  it('tên miền giống mà khác không thành link', () => {
    for (const url of ['https://shop.vn.evil.com/san-pham/a', 'https://shop.vnx/a', 'http://shop.vn/a', 'https://evil.com/?r=https://shop.vn/a', 'https://shop.vn'])
      expect(splitSiteLinks(`Xem ${url} nhé`, SITE), url).toEqual([{ kind: 'text', text: `Xem ${url} nhé` }])
  })

  it('NEXT_PUBLIC_SITE_URL có gạch chéo cuối vẫn khớp; thiếu thì không có link nào', () => {
    expect(splitSiteLinks('https://shop.vn/san-pham/a', 'https://shop.vn/')).toEqual([{ kind: 'link', href: 'https://shop.vn/san-pham/a' }])
    expect(splitSiteLinks('https://shop.vn/san-pham/a', '')).toEqual([{ kind: 'text', text: 'https://shop.vn/san-pham/a' }])
  })

  it('nhiều link, xuống dòng, và ghép lại đúng câu gốc', () => {
    const text = 'Dạ có hai mẫu:\nhttps://shop.vn/san-pham/a\nhttps://shop.vn/san-pham/b.'
    const parts = splitSiteLinks(text, SITE)
    expect(parts.filter((p) => p.kind === 'link')).toHaveLength(2)
    expect(joined(parts)).toBe(text)
    expect(splitSiteLinks('', SITE)).toEqual([])
  })
})
