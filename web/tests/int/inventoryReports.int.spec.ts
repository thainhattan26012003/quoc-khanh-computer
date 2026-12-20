import ExcelJS from 'exceljs'
import { createLocalReq, getPayload, type Payload, type PayloadRequest } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { reportEndpoint } from '@/endpoints/reports'
import { loadLedger, loadLosses, loadSaleLines, purchaseInvoices } from '@/lib/inventory/reportData'
import { loadOverview } from '@/lib/staff/overview'
import { resolveRange } from '@/lib/staff/period'
import { grossProfit, missingCost, saleWarnings, stockCard, stockSummary } from '@/lib/inventory/reports'
import { cancelVoucher, postVoucher } from '@/lib/inventory/vouchers'
import type { User } from '@/payload-types'
import { dayOnly, newProduct, postPurchase, vnDayAgo, type StaffUser } from '../helpers/inventory'

let payload: Payload
let user: StaffUser
const run = Date.now().toString(36)

const reqOf = (extra: Record<string, unknown>) => ({ payload, context: { skipRevalidate: true }, ...extra }) as unknown as PayloadRequest
const staffReq = () => createLocalReq({ user: user as User & { collection: 'users' }, context: { skipRevalidate: true } }, payload)

const newOrder = (productId: number, qty: number) =>
  payload.create({
    collection: 'orders',
    data: { source: 'store', customerName: 'Khách', payment: 'cod', lines: [{ product: productId, nameSnapshot: 'x', unitPrice: 300000, qty }] } as never,
    overrideAccess: true,
  })

async function writeOff(productId: number, qty: number) {
  const v = await payload.create({
    collection: 'inventory-vouchers',
    data: { type: 'write_off', status: 'draft', reason: 'Vỡ', docDate: dayOnly(vnDayAgo(0)), lines: [{ product: productId, qty }] } as never,
    user,
    overrideAccess: false,
  })
  await postVoucher(await staffReq(), v.id)
  return v
}

async function call(name: string, query: Record<string, unknown>, who: StaffUser | null = user) {
  return reportEndpoint.handler(reqOf({ user: who, routeParams: { name }, query }))
}

describe('inventory reports', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    const u = await payload.create({ collection: 'users', data: { email: `rp-${run}@test.local`, password: 'Passw0rd!x', name: 'RP' } })
    user = { id: u.id, collection: 'users' }
  })

  async function scenario() {
    const p = await newProduct(payload)
    await postPurchase(payload, user, [{ product: p.id, qty: 10, unitCost: 100000 }], vnDayAgo(10))
    await postPurchase(payload, user, [{ product: p.id, qty: 5, unitCost: 130000 }])
    const o = await newOrder(p.id, 3)
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'confirmed' }, overrideAccess: true })
    const xh = await writeOff(p.id, 1)
    return { p, xh, order: o }
  }
  const period = { from: vnDayAgo(5), to: vnDayAgo(0) }

  it('summarises opening, in, out and closing from the live ledger', async () => {
    const { p } = await scenario()
    const { opening, rows, products } = await loadLedger(payload, period)
    const s = stockSummary(opening, rows, products).find((x) => x.productId === p.id)
    expect(s).toMatchObject({ sku: p.sku, openQty: 10, openValue: 1_000_000, inQty: 5, inValue: 650_000, outQty: 4, outValue: 440_000, closeQty: 11, closeValue: 1_210_000 })
    expect(s!.openQty + s!.inQty - s!.outQty).toBe(s!.closeQty)
  })

  it('shows the closing balance as the product stock and the card line by line', async () => {
    const { p, order } = await scenario()
    const { opening, rows } = await loadLedger(payload, { ...period, productId: p.id })
    const lines = stockCard(opening.get(p.id) ?? { qty: 0, value: 0 }, rows)
    expect(lines.map((l) => [l.inQty, l.outQty, l.balanceQty, l.balanceValue])).toEqual([
      [5, 0, 15, 1_650_000],
      [0, 3, 12, 1_320_000],
      [0, 1, 11, 1_210_000],
    ])
    expect(rows[1].docCode).toBe((await payload.findByID({ collection: 'orders', id: order.id, overrideAccess: true, depth: 0 })).code)
    expect(rows[0].docCode).toMatch(/^NM-/)
    expect(rows.every((r) => r.productId === p.id)).toBe(true)
  })

  it('leaves cancelled rows out, and before-period rows form the opening', async () => {
    const { p, xh } = await scenario()
    await cancelVoucher(await staffReq(), xh.id, 'nhầm')
    const { opening, rows, products } = await loadLedger(payload, period)
    const s = stockSummary(opening, rows, products).find((x) => x.productId === p.id)
    expect(s).toMatchObject({ outQty: 3, outValue: 330_000, closeQty: 12, closeValue: 1_320_000 })
    // A period that starts after everything: the product only has an opening.
    const later = await loadLedger(payload, { from: vnDayAgo(-1), to: vnDayAgo(-1), productId: p.id })
    expect(later.rows).toHaveLength(0)
    expect(later.opening.get(p.id)).toEqual({ qty: 12, value: 1_320_000 })
  })

  const productAt = (id: number) => payload.findByID({ collection: 'products', id, depth: 0, overrideAccess: true })
  const missingOf = async (id: number) => (await loadLedger(payload, { ...period, productId: id })).costMissingIds.has(id)

  it('lists a product created with stock and no cost', async () => {
    const p = await newProduct(payload, { stockQty: 3 })
    const { opening, rows, products, costMissingIds } = await loadLedger(payload, { ...period, productId: p.id })
    expect(costMissingIds.has(p.id)).toBe(true)
    expect(missingCost(stockSummary(opening, rows, products), costMissingIds)).toEqual([p.sku])
  })

  it('does not list a product sold from zero stock, before or after the purchase that settles it', async () => {
    const p = await newProduct(payload, { allowPreorder: true })
    const o = await newOrder(p.id, 2)
    await payload.update({ collection: 'orders', id: o.id, data: { status: 'confirmed' }, overrideAccess: true })
    // No unit on hand is unpriced; the sale costed at 0 is lãi gộp's warning, not this one.
    expect(await missingOf(p.id)).toBe(false)
    await postPurchase(payload, user, [{ product: p.id, qty: 5, unitCost: 100000 }])
    expect(await missingOf(p.id)).toBe(false)
  })

  it('keeps listing unpriced stock after a priced purchase lands on it; an opening voucher with a price clears it', async () => {
    const p = await newProduct(payload, { stockQty: 10 })
    await postPurchase(payload, user, [{ product: p.id, qty: 5, unitCost: 100000 }])
    // 15 units worth 500.000: the 10 old ones still count at 0 in the average.
    expect(await productAt(p.id)).toMatchObject({ stockQty: 15, stockValue: 500000 })
    expect(await missingOf(p.id)).toBe(true)
    const dk = await payload.create({
      collection: 'inventory-vouchers',
      data: { type: 'opening', status: 'draft', docDate: dayOnly(vnDayAgo(0)), lines: [{ product: p.id, qty: 15, unitCost: 90000 }] } as never,
      user,
      overrideAccess: false,
    })
    await postVoucher(await staffReq(), dk.id)
    expect(await missingOf(p.id)).toBe(false)
  })

  it('stops listing unpriced stock once it is all gone', async () => {
    const p = await newProduct(payload, { stockQty: 2 })
    expect(await missingOf(p.id)).toBe(true)
    await writeOff(p.id, 2)
    expect(await missingOf(p.id)).toBe(false)
  })

  it('does not list a product with a priced purchase, nor one without rows', async () => {
    const p = await newProduct(payload)
    await postPurchase(payload, user, [{ product: p.id, qty: 1, unitCost: 5 }])
    expect(await missingOf(p.id)).toBe(false)
    expect(await missingOf((await newProduct(payload)).id)).toBe(false)
  })

  it('nhap-xuat-ton answers an xlsx with the title row 4 and the product row', async () => {
    const { p } = await scenario()
    const res = await call('nhap-xuat-ton', period)
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toContain('spreadsheetml.sheet')
    expect(res.headers.get('Content-Disposition')).toContain(`nhap-xuat-ton_${period.from}_${period.to}.xlsx`)
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load((await res.arrayBuffer()) as ArrayBuffer)
    const ws = wb.worksheets[0]
    expect(String(ws.getRow(2).getCell(1).value)).toContain(period.from.split('-').reverse().join('/'))
    expect(ws.getRow(4).getCell(1).value).toBe('STT')
    let row: ExcelJS.Row | undefined
    ws.eachRow((r) => { if (r.getCell(2).value === p.sku) row = r })
    expect(row).toBeDefined()
    expect(row!.values).toEqual(expect.arrayContaining([10, 1_000_000, 5, 650_000, 4, 440_000, 11, 1_210_000]))
    expect(String(ws.getRow(ws.rowCount).getCell(1).value)).toBe('Tổng cộng')
  })

  it('the-kho needs a product, and answers that product card', async () => {
    const { p } = await scenario()
    expect((await call('the-kho', period)).status).toBe(400)
    expect((await call('the-kho', { ...period, product: '999999999' })).status).toBe(404)
    const res = await call('the-kho', { ...period, product: String(p.id) })
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Disposition')).toContain(`the-kho_${p.sku}_${period.from}_${period.to}.xlsx`)
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load((await res.arrayBuffer()) as ArrayBuffer)
    const ws = wb.worksheets[0]
    expect(ws.getRow(4).getCell(1).value).toBe('Ngày')
    expect(ws.rowCount).toBeGreaterThanOrEqual(8)
    // Unit costs: whole numbers print without a trailing separator ("110,000", not "110,000.").
    let costs = 0
    ws.getColumn(6).eachCell((c, r) => {
      if (r <= 4 || typeof c.value !== 'number') return
      costs += 1
      expect(c.numFmt).toBe(Number.isInteger(c.value) ? '#,##0' : '#,##0.00')
    })
    expect(costs).toBeGreaterThan(0)
  })

  describe('gross profit and purchase invoices', () => {
    const range = { from: vnDayAgo(3), to: vnDayAgo(0) }
    const setStatus = (id: number, status: string) => payload.update({ collection: 'orders', id, data: { status } as never, overrideAccess: true })
    const pricedOrder = (productId: number, qty: number, unitPrice: number) =>
      payload.create({
        collection: 'orders',
        data: { source: 'store', customerName: 'Khách', payment: 'cod', lines: [{ product: productId, nameSnapshot: 'x', unitPrice, qty, vatRate: 10 }] } as never,
        overrideAccess: true,
      })
    const mine = async (id: number, group: 'product' | 'day' = 'product') => {
      const { lines } = await loadSaleLines(payload, { ...range, productId: id })
      return grossProfit(lines, { writeOff: 0, stocktakeDiff: 0 }, group)
    }

    it('takes revenue ex-VAT and cost from the ledger; a customer return takes both back', async () => {
      const p = await newProduct(payload, { price: 11_000_000, vatRate: 10 })
      await postPurchase(payload, user, [{ product: p.id, qty: 3, unitCost: 8_000_000 }], vnDayAgo(2))
      const o = await pricedOrder(p.id, 2, 11_000_000)
      await setStatus(o.id, 'confirmed')
      expect((await mine(p.id)).rows).toEqual([{ key: String(p.id), label: p.name, revenue: 20_000_000, cogs: 16_000_000, profit: 4_000_000, margin: 0.2 }])

      await setStatus(o.id, 'shipping')
      await setStatus(o.id, 'completed')
      const kt = await payload.create({
        collection: 'inventory-vouchers',
        data: { type: 'customer_return', status: 'draft', order: o.id, docDate: dayOnly(vnDayAgo(0)), lines: [{ product: p.id, qty: 1 }] } as never,
        user,
        overrideAccess: false,
      })
      await postVoucher(await staffReq(), kt.id)
      const row = (await mine(p.id)).rows[0]
      expect(row).toMatchObject({ revenue: 10_000_000, cogs: 8_000_000, profit: 2_000_000 })
      const { lines } = await loadSaleLines(payload, { ...range, productId: p.id })
      expect(lines.map((l) => [l.kind, l.qty, l.revenue, l.cogs])).toEqual([
        ['sale', 2, 20_000_000, 16_000_000],
        ['customer_return', -1, -10_000_000, -8_000_000],
      ])
    })

    it('a cancelled order restores revenue and cost to zero, and the by-day view sums the same', async () => {
      const p = await newProduct(payload, { price: 1_100_000, vatRate: 10 })
      await postPurchase(payload, user, [{ product: p.id, qty: 5, unitCost: 500_000 }], vnDayAgo(2))
      const o = await pricedOrder(p.id, 2, 1_100_000)
      await setStatus(o.id, 'confirmed')
      await setStatus(o.id, 'cancelled')
      expect((await loadSaleLines(payload, { ...range, productId: p.id })).lines.map((l) => l.kind)).toEqual(['sale', 'cancel_restore'])
      expect((await mine(p.id, 'day')).total).toMatchObject({ revenue: 0, cogs: 0, profit: 0, margin: null })
    })

    it('uses the quantity-weighted unit price of the order lines of one product', async () => {
      const p = await newProduct(payload, { price: 1_000_000, vatRate: 10 })
      await postPurchase(payload, user, [{ product: p.id, qty: 5, unitCost: 500_000 }], vnDayAgo(2))
      const o = await payload.create({
        collection: 'orders',
        data: {
          source: 'store',
          customerName: 'Khách',
          payment: 'cod',
          lines: [
            { product: p.id, nameSnapshot: 'x', unitPrice: 1_000_000, qty: 1, vatRate: 10 },
            { product: p.id, nameSnapshot: 'x', unitPrice: 1_200_000, qty: 3, vatRate: 10 },
          ],
        } as never,
        overrideAccess: true,
      })
      await setStatus(o.id, 'confirmed')
      // (1 × 1.000.000 + 3 × 1.200.000) / 4 = 1.150.000 a unit; × 4 = 4.600.000 gross → 4.181.818 ex-VAT.
      expect((await mine(p.id)).total).toMatchObject({ revenue: 4_181_818, cogs: 2_000_000 })
    })

    it('a purchase after a sale from zero stock settles the cost as a cogs_adjust line', async () => {
      const p = await newProduct(payload, { allowPreorder: true, price: 1_100_000, vatRate: 10 })
      const o = await pricedOrder(p.id, 2, 1_100_000)
      await setStatus(o.id, 'confirmed')
      await postPurchase(payload, user, [{ product: p.id, qty: 5, unitCost: 100_000 }])
      const { lines, costMissing } = await loadSaleLines(payload, { ...range, productId: p.id })
      expect(lines.map((l) => [l.kind, l.revenue, l.cogs])).toEqual([
        ['sale', 2_000_000, 0],
        ['cogs_adjust', 0, 200_000],
      ])
      expect((await mine(p.id)).total).toMatchObject({ revenue: 2_000_000, cogs: 200_000, profit: 1_800_000 })
      expect((await mine(p.id)).cogsAdjust).toBe(200_000)
      // The sale itself was costed at 0: lãi gộp says so.
      expect(costMissing).toEqual({ rows: 1, skus: [p.sku] })
    })

    it('warns about sales costed at 0 before the opening voucher, on screen data, in the Excel file and on the dashboard', async () => {
      const p = await newProduct(payload, { stockQty: 4, price: 1_100_000, vatRate: 10 })
      const o = await pricedOrder(p.id, 1, 1_100_000)
      const overview = async () => {
        const now = new Date()
        return loadOverview(payload, resolveRange('month', undefined, undefined, now), now)
      }
      const before = await overview()
      await setStatus(o.id, 'confirmed')
      const sales = await loadSaleLines(payload, { ...range, productId: p.id })
      expect(sales.costMissing).toEqual({ rows: 1, skus: [p.sku] })
      expect(saleWarnings(sales)).toEqual([`Có 1 dòng bán chưa có giá vốn (giá vốn tính 0): ${p.sku}`])
      expect((await overview()).grossProfitCostMissing - before.grossProfitCostMissing).toBe(1)

      const res = await call('lai-gop', { ...range, group: 'product' })
      const wb = new ExcelJS.Workbook()
      await wb.xlsx.load((await res.arrayBuffer()) as ArrayBuffer)
      // The whole shop's period: other suites' sales may be listed first, so only the wording is checked.
      expect(String(wb.worksheets[0].getRow(3).getCell(1).value)).toMatch(/^Có \d+ dòng bán chưa có giá vốn \(giá vốn tính 0\): /)
    })

    it('warns about a sale row whose order line is gone, instead of showing a silent 0 revenue', async () => {
      const p = await newProduct(payload, { price: 1_100_000, vatRate: 10 })
      const q = await newProduct(payload, { price: 1_100_000, vatRate: 10 })
      await postPurchase(payload, user, [{ product: p.id, qty: 5, unitCost: 500_000 }, { product: q.id, qty: 5, unitCost: 500_000 }], vnDayAgo(2))
      const o = await payload.create({
        collection: 'orders',
        data: {
          source: 'store',
          customerName: 'Khách',
          payment: 'cod',
          lines: [
            { product: p.id, nameSnapshot: 'x', unitPrice: 1_100_000, qty: 1, vatRate: 10 },
            { product: q.id, nameSnapshot: 'y', unitPrice: 1_100_000, qty: 1, vatRate: 10 },
          ],
        } as never,
        overrideAccess: true,
      })
      await setStatus(o.id, 'confirmed')
      // Staff remove q's line from the confirmed order: q's sale is restored, both rows now have no order line.
      const saved = (await payload.findByID({ collection: 'orders', id: o.id, depth: 0, overrideAccess: true })).lines
      await payload.update({ collection: 'orders', id: o.id, data: { lines: saved.filter((l) => l.product === p.id) } as never, overrideAccess: true })
      const sales = await loadSaleLines(payload, { ...range, productId: q.id })
      expect(sales.lines.map((l) => [l.kind, l.revenue])).toEqual([
        ['sale', 0],
        ['cancel_restore', 0],
      ])
      expect(sales.unmatched).toEqual({ rows: 2, orders: [o.code] })
      expect((await loadSaleLines(payload, { ...range, productId: p.id })).unmatched.rows).toBe(0)
    })

    it('write-off and stocktake losses are summed per period', async () => {
      const p = await newProduct(payload)
      await postPurchase(payload, user, [{ product: p.id, qty: 10, unitCost: 100_000 }], vnDayAgo(2))
      await writeOff(p.id, 2)
      const st = await payload.create({
        collection: 'inventory-vouchers',
        data: { type: 'stocktake', status: 'draft', docDate: dayOnly(vnDayAgo(0)), lines: [{ product: p.id, qty: 9 }] } as never,
        user,
        overrideAccess: false,
      })
      await postVoucher(await staffReq(), st.id)
      // 10 − 2 = 8 on hand; counted 9: a surplus of 1 unit at 100.000 is negative.
      expect(await loadLosses(payload, { ...range, productId: p.id })).toEqual({ writeOff: 200_000, stocktakeDiff: -100_000 })
    })

    it('lists a purchase per VAT rate, a supplier return as negative, and leaves cancelled vouchers out', async () => {
      const p = await newProduct(payload)
      const p2 = await newProduct(payload)
      const nm = await postPurchase(
        payload,
        user,
        [
          { product: p.id, qty: 2, unitCost: 1_000_000, vatRate: 10 },
          { product: p2.id, qty: 1, unitCost: 500_000, vatRate: 8 },
        ],
        vnDayAgo(0),
        { invoiceSymbol: 'AA/26E', invoiceNo: '123', invoiceDate: dayOnly(vnDayAgo(1)) },
      )
      const gone = await postPurchase(payload, user, [{ product: p.id, qty: 1, unitCost: 100_000, vatRate: 10 }])
      await cancelVoucher(await staffReq(), gone.id, 'nhầm')
      const supplier = typeof nm.supplier === 'object' && nm.supplier ? nm.supplier.id : nm.supplier
      const tl = await payload.create({
        collection: 'inventory-vouchers',
        data: { type: 'purchase_return', status: 'draft', supplier, sourceVoucher: nm.id, docDate: dayOnly(vnDayAgo(0)), lines: [{ product: p.id, qty: 1, vatRate: 10 }] } as never,
        user,
        overrideAccess: false,
      })
      await postVoucher(await staffReq(), tl.id)

      const all = await purchaseInvoices(payload, range)
      const of = (code: string | null | undefined) => all.filter((r) => r.docCode === code)
      expect(of(nm.code)).toEqual([
        { docCode: nm.code, invoiceSymbol: 'AA/26E', invoiceNo: '123', invoiceDate: vnDayAgo(1).split('-').reverse().join('/'), supplier: expect.stringContaining('NCC kiểm thử'), taxCode: '0312345678', amount: 500_000, vatRate: 8, vatAmount: 40_000 },
        { docCode: nm.code, invoiceSymbol: 'AA/26E', invoiceNo: '123', invoiceDate: vnDayAgo(1).split('-').reverse().join('/'), supplier: expect.stringContaining('NCC kiểm thử'), taxCode: '0312345678', amount: 2_000_000, vatRate: 10, vatAmount: 200_000 },
      ])
      expect(of(gone.code)).toEqual([])
      expect(of(tl.code ?? (await payload.findByID({ collection: 'inventory-vouchers', id: tl.id, depth: 0, overrideAccess: true })).code)).toMatchObject([{ amount: -1_000_000, vatRate: 10, vatAmount: -100_000 }])
      // A period that ends before the voucher date does not list it.
      expect((await purchaseInvoices(payload, { from: vnDayAgo(30), to: vnDayAgo(20) })).filter((r) => r.docCode === nm.code)).toEqual([])
    })

    it('lai-gop and bang-ke-mua-vao answer xlsx files; lai-gop validates the group', async () => {
      const p = await newProduct(payload, { price: 1_100_000, vatRate: 10 })
      await postPurchase(payload, user, [{ product: p.id, qty: 2, unitCost: 500_000 }], vnDayAgo(2))
      await setStatus((await pricedOrder(p.id, 1, 1_100_000)).id, 'confirmed')
      const res = await call('lai-gop', { ...range, group: 'product' })
      expect(res.status).toBe(200)
      expect(res.headers.get('Content-Disposition')).toContain(`lai-gop_product_${range.from}_${range.to}.xlsx`)
      const wb = new ExcelJS.Workbook()
      await wb.xlsx.load((await res.arrayBuffer()) as ArrayBuffer)
      const ws = wb.worksheets[0]
      expect(ws.getRow(4).getCell(1).value).toBe('Mặt hàng')
      let found: ExcelJS.Row | undefined
      ws.eachRow((r) => { if (r.getCell(1).value === p.name) found = r })
      expect(found!.values).toEqual(expect.arrayContaining([1_000_000, 500_000, 500_000, 0.5]))
      expect((await call('lai-gop', { ...range, group: 'sai' })).status).toBe(400)
      expect((await call('lai-gop', range)).status).toBe(200)

      const bk = await call('bang-ke-mua-vao', range)
      expect(bk.status).toBe(200)
      expect(bk.headers.get('Content-Disposition')).toContain(`bang-ke-mua-vao_${range.from}_${range.to}.xlsx`)
      const wb2 = new ExcelJS.Workbook()
      await wb2.xlsx.load((await bk.arrayBuffer()) as ArrayBuffer)
      expect(wb2.worksheets[0].getRow(4).getCell(1).value).toBe('STT')
      expect((await call('lai-gop', range, null)).status).toBe(401)
    })
  })

  it('refuses anonymous callers, unknown reports and bad dates', async () => {
    expect((await call('nhap-xuat-ton', period, null)).status).toBe(401)
    expect((await call('khong-co', period)).status).toBe(404)
    expect((await call('nhap-xuat-ton', { from: '2026-02-31', to: '2026-03-01' })).status).toBe(400)
  })
})
