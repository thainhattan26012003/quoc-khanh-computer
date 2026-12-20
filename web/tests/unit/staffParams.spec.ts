import { describe, expect, it } from 'vitest'

import { cleanText, normalizeSearchParams } from '@/lib/staff/params'

describe('normalizeSearchParams', () => {
  it('lấy phần tử đầu của mảng và bỏ ký tự điều khiển ở mọi giá trị (NUL làm ILIKE của Postgres lỗi)', () => {
    expect(
      normalizeSearchParams({ q: 'a\u0000b', from: ['2026-12-01\u001f', 'x'], code: '\u007fNM-1', empty: [], none: undefined }),
    ).toEqual({ q: 'ab', from: '2026-12-01', code: 'NM-1', empty: undefined, none: undefined })
  })

  it('không cắt khoảng trắng: việc đó thuộc từng bộ đọc tham số', () => {
    expect(normalizeSearchParams({ q: ' a b ' })).toEqual({ q: ' a b ' })
  })

  it('không có searchParams thì rỗng', () => {
    expect(normalizeSearchParams(undefined)).toEqual({})
  })
})

describe('cleanText', () => {
  it('bỏ ký tự điều khiển và khoảng trắng hai đầu; không phải chuỗi thì rỗng', () => {
    expect(cleanText('\u0000 a\tb \u007f')).toBe('ab')
    expect(cleanText(undefined)).toBe('')
    expect(cleanText(42)).toBe('')
  })
})
