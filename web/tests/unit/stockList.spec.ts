import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'

import { stockWorkbook } from '@/lib/excel/stockSheet'
import { daysLeft, parseStockQuery, SLOW_DAYS, stockStatus, type StockRow } from '@/lib/staff/stockList'

describe('stockStatus', () => {
  it('hết, âm, sắp hết (tồn bằng ngưỡng), còn hàng', () => {
    expect(stockStatus(0, 3)).toBe('out')
    expect(stockStatus(-1, 3)).toBe('negative')
    expect(stockStatus(3, 3)).toBe('low')
    expect(stockStatus(1, 3)).toBe('low')
    expect(stockStatus(4, 3)).toBe('ok')
  })

  it('ngưỡng 0: mã có tồn không bao giờ là sắp hết', () => {
    expect(stockStatus(1, 0)).toBe('ok')
    expect(stockStatus(0, 0)).toBe('out')
  })
})

describe('daysLeft', () => {
  it('tồn ÷ (bán 30 ngày ÷ 30), làm tròn xuống', () => {
    expect(daysLeft(4, 18)).toBe(6)
    expect(daysLeft(30, 30)).toBe(30)
    expect(daysLeft(1, 90)).toBe(0)
  })

  it('không bán trong 30 ngày: không tính được; hết hoặc âm: 0', () => {
    expect(daysLeft(5, 0)).toBeNull()
    expect(daysLeft(5, -2)).toBeNull()
    expect(daysLeft(0, 9)).toBe(0)
    expect(daysLeft(-3, 9)).toBe(0)
  })
})

describe('parseStockQuery', () => {
  it('giá trị lạ rơi về mặc định: tất cả, theo SKU tăng dần, trang 1, 50 dòng', () => {
    expect(parseStockQuery({ filter: 'x', sort: 'drop table', page: '0' })).toEqual({
      filter: 'all',
      sort: 'sku',
      dir: 'asc',
      page: 1,
      pageSize: 50,
    })
  })

  it('đọc bộ lọc, tìm, danh mục, sắp xếp, trang', () => {
    expect(
      parseStockQuery({ filter: 'low', q: '  G304 ', category: '12', sort: 'stockValue', dir: 'desc', page: '3' }),
    ).toEqual({ filter: 'low', q: 'G304', categoryId: 12, sort: 'stockValue', dir: 'desc', page: 3, pageSize: 50 })
  })

  it('mảng thì lấy phần tử đầu; tìm cắt 60 ký tự; danh mục và trang sai dạng bị bỏ', () => {
    const q = parseStockQuery({
      filter: ['no-cost', 'low'],
      q: 'x'.repeat(80),
      category: '1e3',
      page: '99999999999',
      dir: 'DESC',
    })
    expect(q.filter).toBe('no-cost')
    expect(q.q).toHaveLength(60)
    expect(q.categoryId).toBeUndefined()
    expect(q.page).toBe(1)
    expect(q.dir).toBe('asc')
    expect(parseStockQuery({ q: '   ' }).q).toBeUndefined()
  })

  it('ký tự điều khiển (NUL…) bị bỏ khỏi ô tìm: không tới được Postgres', () => {
    expect(parseStockQuery({ q: '\u0000G304\u001f\u007f ' }).q).toBe('G304')
    expect(parseStockQuery({ q: '\u0000' }).q).toBeUndefined()
  })

  it('tồn lâu là 90 ngày (chủ chốt)', () => {
    expect(SLOW_DAYS).toBe(90)
  })
})

const row = (over: Partial<StockRow>): StockRow => ({
  id: 1,
  sku: 'G304-BK',
  name: 'Chuột Logitech G304',
  category: 'Chuột',
  stockQty: 4,
  avgCost: 617_500,
  stockValue: 2_470_000,
  price: 790_000,
  threshold: 3,
  sold30: 18,
  daysLeft: 6,
  lastInAt: '2026-12-01T03:00:00.000Z',
  lastOutAt: '2026-12-19T03:00:00.000Z',
  status: 'ok',
  slow: false,
  costMissing: false,
  ...over,
})

describe('stockWorkbook', () => {
  it('dòng 1 công ty, dòng 2 ngày, dòng 4 tiêu đề, mỗi mã một dòng, giá trị tồn là số, dòng tổng', async () => {
    const wb = stockWorkbook(
      'Cửa hàng Quốc Khánh',
      [row({}), row({ id: 2, sku: '=HYPERLINK("x")', name: 'Bàn phím', stockQty: 0, stockValue: 0, daysLeft: 0, status: 'out', lastOutAt: null })],
      '2026-12-21',
    )
    // Đi qua file thật để chắc kiểu ô còn nguyên khi mở bằng Excel.
    const back = new ExcelJS.Workbook()
    await back.xlsx.load((await wb.xlsx.writeBuffer()) as ArrayBuffer)
    const ws = back.worksheets[0]
    expect(ws.getRow(1).getCell(1).value).toBe('Cửa hàng Quốc Khánh')
    expect(String(ws.getRow(2).getCell(1).value)).toContain('21/12/2026')
    const headers = (ws.getRow(4).values as unknown[]).slice(1)
    const col = (h: string) => headers.indexOf(h) + 1
    expect(col('Giá trị tồn')).toBeGreaterThan(0)
    expect(ws.getRow(5).getCell(col('SKU')).value).toBe('G304-BK')
    expect(ws.getRow(5).getCell(col('Giá trị tồn')).value).toBe(2_470_000)
    expect(ws.getRow(5).getCell(col('Đủ bán (ngày)')).value).toBe(6)
    expect(ws.getRow(5).getCell(col('Tình trạng')).value).toBe('Còn hàng')
    // Chuỗi bắt đầu bằng "=" không thành công thức.
    expect(ws.getRow(6).getCell(col('SKU')).value).toBe(`'=HYPERLINK("x")`)
    expect(ws.getRow(6).getCell(col('Tình trạng')).value).toBe('Hết hàng')
    expect(ws.getRow(7).getCell(1).value).toBe('Tổng cộng')
    expect(ws.getRow(7).getCell(col('Tồn')).value).toBe(4)
    expect(ws.getRow(7).getCell(col('Giá trị tồn')).value).toBe(2_470_000)
    expect(ws.rowCount).toBe(7)
  })
})
