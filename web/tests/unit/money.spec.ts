import { describe, expect, it } from 'vitest'

import { soTienBangChu } from '@/lib/domain/money'

describe('soTienBangChu', () => {
  it.each([
    [0, 'Không đồng'],
    [15, 'Mười lăm đồng'],
    [21, 'Hai mươi mốt đồng'],
    [24, 'Hai mươi bốn đồng'],
    [105, 'Một trăm linh năm đồng'],
    [1250000, 'Một triệu hai trăm năm mươi nghìn đồng'],
    [1000005, 'Một triệu không trăm linh năm đồng'],
    [2000000000, 'Hai tỷ đồng'],
    [10, 'Mười đồng'],
    [5, 'Năm đồng'],
    [1001, 'Một nghìn không trăm linh một đồng'],
    [115, 'Một trăm mười lăm đồng'],
    [1500000000, 'Một tỷ năm trăm triệu đồng'],
    [1000000000000, 'Một nghìn tỷ đồng'],
  ])('%i → %s', (n, words) => {
    expect(soTienBangChu(n)).toBe(words)
  })
})
