import { describe, expect, it } from 'vitest'

import { grossProfit, missingCost, missingCostText, parsePeriod, saleWarnings, stockCard, stockSummary, type LedgerRow, type Opening, type SaleLine } from '@/lib/inventory/reports'

const P = { id: 1, sku: 'A1', name: 'Hàng A' }
const row = (over: Partial<LedgerRow>): LedgerRow => ({
  productId: 1,
  sku: 'A1',
  name: 'Hàng A',
  category: null,
  occurredAt: '2026-12-10T03:00:00.000Z',
  kind: 'purchase',
  qtyChange: 0,
  valueChange: 0,
  cogsAdjust: 0,
  qtyAfter: 0,
  valueAfter: 0,
  unitCost: 0,
  docCode: 'NM-2612-0001',
  note: null,
  orderId: null,
  ...over,
})
const opening: Opening = new Map([[1, { qty: 10, value: 1_000_000 }]])

describe('stockSummary', () => {
  const rows = [
    row({ qtyChange: 5, valueChange: 650_000, unitCost: 130_000 }),
    row({ kind: 'sale', qtyChange: -3, valueChange: -330_000, unitCost: 110_000, docCode: 'DH-1' }),
    row({ kind: 'write_off', qtyChange: -1, valueChange: -110_000, unitCost: 110_000, docCode: 'XH-1' }),
  ]

  it('sums in, out and closing balance', () => {
    const [s] = stockSummary(opening, rows, [P])
    expect(s).toMatchObject({ openQty: 10, openValue: 1_000_000, inQty: 5, inValue: 650_000, outQty: 4, outValue: 440_000, closeQty: 11, closeValue: 1_210_000 })
  })

  it('keeps open + in - out = close for quantity and value', () => {
    const [s] = stockSummary(opening, [...rows, row({ kind: 'sale', qtyChange: -2, valueChange: 0, cogsAdjust: -400_000 })], [P])
    expect(s.openQty + s.inQty - s.outQty).toBe(s.closeQty)
    expect(s.openValue + s.inValue - s.outValue).toBe(s.closeValue)
  })

  it('adds a cogsAdjust to the outgoing value', () => {
    const [s] = stockSummary(opening, [row({ qtyChange: 1, valueChange: 100_000, cogsAdjust: -400_000 })], [P])
    expect(s.outValue).toBe(400_000)
    expect(s.closeValue).toBe(1_000_000 + 100_000 - 400_000)
  })

  it('puts a price-only reset in the in or out column with zero quantity', () => {
    const up = stockSummary(opening, [row({ kind: 'opening', qtyChange: 0, valueChange: 50_000 })], [P])[0]
    expect(up).toMatchObject({ inQty: 0, inValue: 50_000, outValue: 0 })
    const down = stockSummary(opening, [row({ kind: 'opening', qtyChange: 0, valueChange: -50_000 })], [P])[0]
    expect(down).toMatchObject({ outQty: 0, outValue: 50_000, inValue: 0, closeValue: 950_000 })
  })

  it('lists products with opening stock only, and drops all-zero products', () => {
    const out = stockSummary(opening, [], [P, { id: 2, sku: 'B2', name: 'Hàng B' }])
    expect(out.map((s) => s.sku)).toEqual(['A1'])
    expect(out[0]).toMatchObject({ inQty: 0, outQty: 0, closeQty: 10, closeValue: 1_000_000 })
  })

  it('opens a product with no earlier row at zero', () => {
    const [s] = stockSummary(new Map(), [row({ qtyChange: 2, valueChange: 200_000 })], [P])
    expect(s).toMatchObject({ openQty: 0, openValue: 0, closeQty: 2, closeValue: 200_000 })
  })
})

describe('stockCard', () => {
  it('runs the balance line by line', () => {
    const lines = stockCard({ qty: 10, value: 1_000_000 }, [
      row({ qtyChange: 5, valueChange: 650_000, unitCost: 130_000, occurredAt: '2026-12-10T03:00:00.000Z' }),
      row({ kind: 'sale', qtyChange: -3, valueChange: -330_000, unitCost: 110_000.123, docCode: 'DH-1', note: 'Đơn lẻ' }),
    ])
    expect(lines).toHaveLength(2)
    expect(lines[0]).toMatchObject({ date: '10/12/2026', inQty: 5, inValue: 650_000, outQty: 0, balanceQty: 15, balanceValue: 1_650_000 })
    expect(lines[1]).toMatchObject({ outQty: 3, outValue: 330_000, unitCost: 110_000.12, balanceQty: 12, balanceValue: 1_320_000, description: 'Bán hàng: Đơn lẻ' })
  })

  it('splits a cogsAdjust into its own line', () => {
    const lines = stockCard({ qty: -2, value: 0 }, [row({ qtyChange: 5, valueChange: 500_000, cogsAdjust: -200_000, qtyAfter: 3, valueAfter: 300_000 })])
    expect(lines).toHaveLength(2)
    expect(lines[0]).toMatchObject({ balanceQty: 3, balanceValue: 500_000 })
    expect(lines[1]).toMatchObject({ description: 'Điều chỉnh giá vốn tồn âm', inQty: 0, outQty: 0, outValue: 200_000, balanceQty: 3, balanceValue: 300_000 })
  })
})

describe('stock card and summary agree on in/out', () => {
  it.each([-200_000, 40_000])('cogsAdjust %i lands in the same column on both reports', (cogsAdjust) => {
    const rows = [
      row({ qtyChange: 5, valueChange: 500_000, cogsAdjust, unitCost: 100_000 }),
      row({ kind: 'sale', qtyChange: -2, valueChange: -240_000, unitCost: 120_000 }),
    ]
    const o = { qty: 1, value: 120_000 }
    const [s] = stockSummary(new Map([[1, o]]), rows, [P])
    const lines = stockCard(o, rows)
    const sum = (f: (l: (typeof lines)[number]) => number) => lines.reduce((a, l) => a + f(l), 0)
    expect(sum((l) => l.inValue)).toBe(s.inValue)
    expect(sum((l) => l.outValue)).toBe(s.outValue)
    expect(lines.at(-1)!.balanceValue).toBe(s.closeValue)
  })

  it('a positive cogsAdjust is a negative outgoing value on its own line', () => {
    const [, adj] = stockCard({ qty: 0, value: 0 }, [row({ qtyChange: 5, valueChange: 500_000, cogsAdjust: 40_000 })])
    expect(adj).toMatchObject({ inValue: 0, outValue: -40_000, balanceValue: 540_000 })
  })
})

describe('missingCost and parsePeriod', () => {
  it('lists the SKUs flagged as missing cost', () => {
    const s = stockSummary(opening, [row({ qtyChange: 1, valueChange: 1 })], [P])
    expect(missingCost(s, new Set([1, 9]))).toEqual(['A1'])
    expect(missingCost(s, new Set())).toEqual([])
  })

  it('caps the on-screen SKU list at 20 and counts the rest', () => {
    const skus = Array.from({ length: 23 }, (_, i) => `S${i + 1}`)
    expect(missingCostText(skus.slice(0, 20))).toBe(skus.slice(0, 20).join(', '))
    expect(missingCostText(skus)).toBe(`${skus.slice(0, 20).join(', ')} và 3 mã khác`)
  })

  it('defaults to the current Vietnam month and rejects bad days', () => {
    const now = new Date('2026-12-19T20:00:00Z') // 03:00 on the 20th in Vietnam
    expect(parsePeriod(undefined, undefined, now)).toEqual({ from: '2026-12-01', to: '2026-12-20' })
    expect(parsePeriod('2026-12-05', '2026-12-06', now)).toEqual({ from: '2026-12-05', to: '2026-12-06' })
    expect(parsePeriod('2026-13-05', undefined, now)).toHaveProperty('error')
    expect(parsePeriod('2026-12-09', '2026-12-08', now)).toHaveProperty('error')
    expect(parsePeriod('0000-01-01', '0000-01-02', now)).toHaveProperty('error') // Postgres không nhận năm 0000
  })
})

describe('grossProfit', () => {
  const line = (over: Partial<SaleLine>): SaleLine => ({
    occurredAt: '2026-12-10T03:00:00.000Z',
    productId: 1,
    productName: 'Hàng A',
    category: 'Chuột',
    kind: 'sale',
    qty: 1,
    revenue: 1_000_000,
    cogs: 800_000,
    ...over,
  })
  const none = { writeOff: 0, stocktakeDiff: 0 }

  it('merges two lines of the same day, and sorts days ascending', () => {
    const r = grossProfit([line({ occurredAt: '2026-12-11T03:00:00.000Z' }), line({}), line({ revenue: 500_000, cogs: 300_000 })], none, 'day')
    expect(r.rows.map((x) => [x.key, x.label, x.revenue, x.cogs, x.profit])).toEqual([
      ['2026-12-10', '10/12/2026', 1_500_000, 1_100_000, 400_000],
      ['2026-12-11', '11/12/2026', 1_000_000, 800_000, 200_000],
    ])
    expect(r.total).toMatchObject({ revenue: 2_500_000, cogs: 1_900_000, profit: 600_000 })
    expect(r.total.margin).toBeCloseTo(0.24)
  })

  it('groups by Vietnam month, using the Vietnam day near midnight', () => {
    const r = grossProfit([line({ occurredAt: '2026-11-30T17:30:00.000Z' }), line({})], none, 'month')
    expect(r.rows.map((x) => [x.key, x.label])).toEqual([['2026-12', '12/2026']])
  })

  it('merges two products of one category, and keeps uncategorised apart', () => {
    const r = grossProfit([line({}), line({ productId: 2, productName: 'Hàng B' }), line({ productId: 3, productName: 'Hàng C', category: null })], none, 'category')
    expect(r.rows.map((x) => [x.label, x.revenue])).toEqual([
      ['Chuột', 2_000_000],
      ['Chưa phân loại', 1_000_000],
    ])
    expect(grossProfit([line({}), line({ productId: 2, productName: 'Hàng B' })], none, 'product').rows).toHaveLength(2)
  })

  it('a cogs_adjust line lowers profit without revenue, and is shown as its own share of the cost', () => {
    const r = grossProfit([line({}), line({ kind: 'cogs_adjust', qty: 0, revenue: 0, cogs: 50_000 }), line({ kind: 'cogs_adjust', qty: 0, revenue: 0, cogs: -20_000 })], none, 'day')
    expect(r.total).toMatchObject({ revenue: 1_000_000, cogs: 830_000, profit: 170_000 })
    expect(r.cogsAdjust).toBe(30_000)
    expect(grossProfit([line({})], none, 'product').cogsAdjust).toBe(0)
  })

  it('margin is null with no revenue; afterLosses takes off write-off and stocktake shortage', () => {
    const r = grossProfit([line({ kind: 'cogs_adjust', qty: 0, revenue: 0, cogs: 50_000 })], { writeOff: 10_000, stocktakeDiff: -4_000 }, 'day')
    expect(r.rows[0].margin).toBeNull()
    expect(r.total.margin).toBeNull()
    expect(r.afterLosses).toBe(-50_000 - 10_000 + 4_000)
    expect(grossProfit([], none, 'day')).toMatchObject({ rows: [], afterLosses: 0 })
  })
})

describe('saleWarnings', () => {
  it('says nothing when every sale has a cost and an order line', () => {
    expect(saleWarnings({ costMissing: { rows: 0, skus: [] }, unmatched: { rows: 0, orders: [] } })).toEqual([])
  })

  it('counts rows and names SKUs or order codes', () => {
    expect(saleWarnings({ costMissing: { rows: 3, skus: ['A1', 'B2'] }, unmatched: { rows: 1, orders: ['DH1'] } })).toEqual([
      'Có 3 dòng bán chưa có giá vốn (giá vốn tính 0): A1, B2',
      'Có 1 dòng bán không còn dòng đơn tương ứng (doanh thu tính 0): DH1',
    ])
  })
})
