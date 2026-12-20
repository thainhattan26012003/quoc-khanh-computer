import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { loadSaleLines } from '@/lib/inventory/reportData'
import { grossProfit } from '@/lib/inventory/reports'
import { loadOverview, restockOrder, type Overview } from '@/lib/staff/overview'
import { resolveRange } from '@/lib/staff/period'
import { newProduct, postPurchase, vnDayAgo, type StaffUser } from '../helpers/inventory'

let payload: Payload
let staff: StaffUser
const run = Date.now().toString(36)
let seq = 0

const DAY_MS = 86400_000
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1

async function confirmedOrder(
  product: { id: number; name: string },
  unitPrice: number,
  qty: number,
) {
  return payload.create({
    collection: 'orders',
    data: {
      source: 'store',
      status: 'confirmed',
      customerName: `Khách tổng quan ${run}-${seq++}`,
      payment: 'cod',
      lines: [{ product: product.id, nameSnapshot: product.name, unitPrice, qty }],
    } as never,
    overrideAccess: true,
  })
}

/** Lãi gộp của kỳ đúng như báo cáo lãi gộp tính (không tự tính lại). */
async function reportProfit(from: string, to: string) {
  const sale = await loadSaleLines(payload, { from, to })
  return grossProfit(sale.lines, { writeOff: 0, stocktakeDiff: 0 }, 'day').total.profit
}

// CSDL kiểm thử dùng chung với các bộ test khác: số theo kỳ so trước/sau, còn quan hệ giữa các số thì so tuyệt đối.
describe('loadOverview', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    const u = await payload.create({
      collection: 'users',
      data: { email: `overview-${run}@test.local`, password: 'Passw0rd!x', name: 'Tổng quan' },
    })
    staff = { id: u.id, collection: 'users' }
  })

  it('doanh thu, số đơn, kỳ trước, lãi gộp như báo cáo, chuỗi theo ngày, giá trị tồn', async () => {
    const now = new Date()
    const range = resolveRange('month', undefined, undefined, now)
    const before = await loadOverview(payload, range, now)

    const p = await newProduct(payload)
    await postPurchase(payload, staff, [{ product: p.id, qty: 10, unitCost: 400000 }])
    // Giá lớn để mã này chắc chắn nằm trong 8 mã bán chạy dù CSDL dùng chung có đơn khác.
    const o1 = await confirmedOrder(p, 45_000_000, 2)
    const o2 = await confirmedOrder(p, 990000, 1)
    // Đơn chốt tháng trước: đặt confirmedAt thẳng vào CSDL (hook luôn đóng dấu "bây giờ").
    const o3 = await confirmedOrder(p, 500000, 1)
    await payload.db.updateOne({
      collection: 'orders',
      id: o3.id,
      data: { confirmedAt: `${range.prevFrom}T05:00:00.000Z` },
      returning: false,
    })

    const after = await loadOverview(payload, range, new Date(now.getTime()))
    expect(after.revenue.value - before.revenue.value).toBe((o1.total ?? 0) + (o2.total ?? 0))
    expect(after.revenue.prev - before.revenue.prev).toBe(o3.total ?? 0)
    expect(after.orders.value - before.orders.value).toBe(2)
    expect(after.orders.prev - before.orders.prev).toBe(1)
    expect(after.revenue.deltaPct).toBeCloseTo(
      (after.revenue.value - after.revenue.prev) / after.revenue.prev,
      10,
    )

    // Lãi gộp lấy đúng số của báo cáo lãi gộp cùng kỳ; tỷ suất = lãi gộp / doanh thu chưa VAT.
    expect(after.grossProfit.value).toBe(await reportProfit(range.from, range.to))
    expect(after.grossProfit.prev).toBe(await reportProfit(range.prevFrom, range.prevTo))
    const sale = await loadSaleLines(payload, { from: range.from, to: range.to })
    const total = grossProfit(sale.lines, { writeOff: 0, stocktakeDiff: 0 }, 'day').total
    expect(after.margin).toBe(total.margin)
    expect(after.grossProfitCostMissing).toBe(sale.costMissing.rows)

    // Mỗi ngày của kỳ đúng một phần tử, theo thứ tự; tổng khớp chỉ số.
    expect(after.series).toHaveLength(daysBetween(range.from, range.to))
    expect(after.series[0].day).toBe(range.from)
    expect(after.series.at(-1)?.day).toBe(range.to)
    expect(new Set(after.series.map((d) => d.day)).size).toBe(after.series.length)
    expect(after.series.reduce((a, d) => a + d.revenue, 0)).toBe(after.revenue.value)
    expect(after.series.reduce((a, d) => a + d.profit, 0)).toBeCloseTo(after.grossProfit.value, 2)

    // Giá trị tồn = tổng stockValue mọi sản phẩm, không theo kỳ.
    const products = await payload.find({
      collection: 'products',
      pagination: false,
      depth: 0,
      overrideAccess: true,
      select: { stockValue: true },
    })
    expect(after.inventoryValue).toBe(products.docs.reduce((a, d) => a + (d.stockValue ?? 0), 0))
    expect(after.skuCount).toBe(products.docs.length)

    // Sản phẩm vừa bán có trong "Bán chạy" nếu đủ lớn; danh sách tối đa 8, sắp theo doanh thu giảm dần.
    expect(after.topSellers.length).toBeLessThanOrEqual(8)
    const tops = after.topSellers.map((t) => t.revenue)
    expect(tops).toEqual([...tops].sort((a, b) => b - a))
    // Mã vừa bán: 2 + 1 chiếc trong kỳ (đơn tháng trước không tính), doanh thu theo đơn giá gồm VAT.
    expect(after.topSellers.find((t) => t.id === p.id)).toEqual({
      id: p.id,
      sku: p.sku,
      name: p.name,
      qty: 3,
      revenue: 2 * 45_000_000 + 990000,
    })
  })

  it('cần nhập hàng: chỉ mã tồn ≤ ngưỡng, mã có bán trước, ít ngày đủ bán trước', async () => {
    const now = new Date()
    // Hết hàng vì bán chạy (bán nhiều để đứng đầu dù CSDL dùng chung), sắp hết có bán, hết mà chưa từng bán.
    const soldOut = await newProduct(payload)
    await postPurchase(payload, staff, [{ product: soldOut.id, qty: 500, unitCost: 100000 }])
    await confirmedOrder(soldOut, 200000, 500)
    const lowSeller = await newProduct(payload)
    await postPurchase(payload, staff, [{ product: lowSeller.id, qty: 5, unitCost: 100000 }])
    await confirmedOrder(lowSeller, 200000, 3)
    const neverSold = await newProduct(payload, { stockQty: 0 })

    const ov = await loadOverview(payload, resolveRange('month', undefined, undefined, now), now)
    expect(ov.restock.length).toBeGreaterThan(0)
    expect(ov.restock.length).toBeLessThanOrEqual(8)
    const ids = ov.restock.map((r) => r.id)
    const docs = await payload.find({
      collection: 'products',
      where: { id: { in: ids } },
      pagination: false,
      depth: 0,
      overrideAccess: true,
      select: { stockQty: true, lowStockThreshold: true },
    })
    for (const r of ov.restock) {
      const d = docs.docs.find((x) => x.id === r.id)
      expect(d, `sản phẩm ${r.id}`).toBeDefined()
      expect(r.stockQty).toBe(d?.stockQty ?? 0)
      expect(r.stockQty).toBeLessThanOrEqual(d?.lowStockThreshold ?? 3)
      if (r.stockQty <= 0) expect(r.daysLeft).toBe(0)
      else if (r.sold30 <= 0) expect(r.daysLeft).toBeNull()
      else expect(r.daysLeft).toBe(Math.floor(r.stockQty / (r.sold30 / 30)))
    }
    // Danh sách đúng thứ tự restockOrder: mọi mã có bán đứng trước mọi mã chưa bán.
    expect(ov.restock).toEqual([...ov.restock].sort(restockOrder))
    const firstUnsold = ov.restock.findIndex((r) => r.sold30 <= 0)
    if (firstUnsold >= 0)
      expect(ov.restock.slice(firstUnsold).every((r) => r.sold30 <= 0)).toBe(true)

    const at = (id: number) => {
      const i = ids.indexOf(id)
      return i < 0 ? Number.POSITIVE_INFINITY : i
    }
    // Mã hết vì bán 500 chiếc trong 30 ngày có mặt và đứng trước mã hết mà chưa từng bán.
    const soldRow = ov.restock.find((r) => r.id === soldOut.id)
    expect(soldRow).toMatchObject({ stockQty: 0, sold30: 500, daysLeft: 0 })
    expect(at(soldOut.id)).toBeLessThan(at(neverSold.id))
    // Mã sắp hết có bán đứng trước mã hết mà chưa bán: nếu mã chưa bán lọt vào danh sách thì mã có bán cũng phải có, ở trên.
    if (at(neverSold.id) < Number.POSITIVE_INFINITY) {
      expect(at(lowSeller.id)).toBeLessThan(at(neverSold.id))
    }
    const row = (
      id: number,
      sku: string,
      stockQty: number,
      sold30: number,
      daysLeft: number | null,
    ) => ({
      id,
      sku,
      name: sku,
      stockQty,
      sold30,
      daysLeft,
    })
    const sorted = [
      row(3, 'C', 0, 0, 0), // hết, chưa từng bán
      row(2, 'B', 2, 3, 20), // sắp hết, có bán
      row(1, 'A', 0, 9, 0), // hết, có bán
      row(4, 'D', 1, 0, null), // sắp hết, chưa bán
    ].sort(restockOrder)
    expect(sorted.map((r) => r.sku)).toEqual(['A', 'B', 'C', 'D'])
  })

  it('kỳ trước không có số liệu: deltaPct null', async () => {
    const now = new Date()
    // Kỳ tùy chọn năm 2001: không đơn nào, kỳ trước cũng không.
    const range = resolveRange('custom', '2001-03-01', '2001-03-31', now)
    expect(range.key).toBe('custom')
    const ov = await loadOverview(payload, range, now)
    expect(ov.revenue).toEqual({ value: 0, prev: 0, deltaPct: null })
    expect(ov.orders).toEqual({ value: 0, prev: 0, deltaPct: null })
    expect(ov.grossProfit.deltaPct).toBeNull()
    expect(ov.margin).toBeNull()
    expect(ov.series).toHaveLength(31)
    expect(ov.series.every((d) => d.revenue === 0 && d.profit === 0)).toBe(true)
  })

  it('kỳ dài hơn 62 ngày gộp chuỗi theo tháng', async () => {
    const now = new Date()
    const range = resolveRange('custom', '2001-01-01', '2001-06-30', now)
    const ov = await loadOverview(payload, range, now)
    expect(ov.series.map((d) => d.day)).toEqual([
      '2001-01',
      '2001-02',
      '2001-03',
      '2001-04',
      '2001-05',
      '2001-06',
    ])

    // Kỳ dài có dữ liệu (90 ngày tới hôm nay): tổng theo tháng vẫn khớp chỉ số.
    const long = resolveRange('custom', vnDayAgo(90), vnDayAgo(0), now)
    expect(long.key).toBe('custom')
    const lv = await loadOverview(payload, long, now)
    expect(lv.series.every((d) => d.day.length === 7)).toBe(true)
    expect(lv.revenue.value).toBeGreaterThan(0)
    expect(lv.series.reduce((a, d) => a + d.revenue, 0)).toBe(lv.revenue.value)
    expect(lv.series.reduce((a, d) => a + d.profit, 0)).toBeCloseTo(lv.grossProfit.value, 2)
  })

  it('vừa xảy ra: tối đa 10, mới nhất trước, có phiếu vừa ghi sổ và đơn vừa chốt', async () => {
    const p = await newProduct(payload)
    const v = await postPurchase(payload, staff, [{ product: p.id, qty: 4, unitCost: 300000 }])
    // Đơn lập rồi được nhân viên chốt ngay: một dòng "Chốt đơn" có tên người chốt, không kèm "Đơn mới".
    const fresh = await payload.create({
      collection: 'orders',
      data: {
        source: 'store',
        status: 'new',
        customerName: `Khách chốt ${run}`,
        payment: 'cod',
        lines: [{ product: p.id, nameSnapshot: p.name, unitPrice: 450000, qty: 1 }],
      } as never,
      overrideAccess: true,
    })
    await payload.update({
      collection: 'orders',
      id: fresh.id,
      data: { status: 'confirmed' } as never,
      user: staff,
      overrideAccess: true,
    })
    const now = new Date()
    const ov = await loadOverview(payload, resolveRange('today', undefined, undefined, now), now)
    expect(ov.activity.length).toBeLessThanOrEqual(10)
    const at = ov.activity.map((a) => Date.parse(a.at))
    expect(at).toEqual([...at].sort((a, b) => b - a))
    const posted = ov.activity.find((a) => a.kind === 'voucher' && a.code === v.code)
    expect(posted).toMatchObject({ href: `/admin/kho/phieu/${v.id}`, who: 'Tổng quan' })
    expect(posted?.text).toContain('Ghi sổ')
    const order = ov.activity.filter((a) => a.kind === 'order' && a.code === fresh.code)
    expect(order).toHaveLength(1)
    expect(order[0]).toMatchObject({
      href: `/admin/collections/orders/${fresh.id}`,
      who: 'Tổng quan',
    })
    expect(order[0].text).toMatch(/^Chốt đơn /)
  })

  it('giá trị tồn theo danh mục: tối đa 6 nhóm và "Khác", lớn trước', async () => {
    const now = new Date()
    const ov = await loadOverview(payload, resolveRange('month', undefined, undefined, now), now)
    expect(ov.stockByCategory.length).toBeLessThanOrEqual(7)
    const named = ov.stockByCategory.filter((c) => c.category !== 'Khác')
    expect(named.length).toBeLessThanOrEqual(6)
    const values = named.map((c) => c.value)
    expect(values).toEqual([...values].sort((a, b) => b - a))

    // "Khác" = tổng các danh mục còn lại (có giá trị dương) ngoài 6 nhóm lớn nhất.
    const [products, categories] = await Promise.all([
      payload.find({
        collection: 'products',
        pagination: false,
        depth: 0,
        overrideAccess: true,
        select: { stockValue: true, category: true },
      }),
      payload.find({
        collection: 'categories',
        pagination: false,
        depth: 0,
        overrideAccess: true,
        select: { name: true },
      }),
    ])
    const nameOf = new Map(categories.docs.map((c) => [c.id, c.name]))
    const byName = new Map<string, number>()
    for (const p of products.docs) {
      const id = typeof p.category === 'object' ? p.category?.id : p.category
      const name = (id != null && nameOf.get(id)) || 'Chưa phân loại'
      byName.set(name, (byName.get(name) ?? 0) + (p.stockValue ?? 0))
    }
    const groups = [...byName.values()].filter((v) => v > 0).sort((a, b) => b - a)
    expect(values).toEqual(groups.slice(0, 6))
    const rest = groups.slice(6).reduce((a, v) => a + v, 0)
    const other = ov.stockByCategory.find((c) => c.category === 'Khác')
    if (rest > 0) expect(other?.value).toBeCloseTo(rest, 2)
    else expect(other).toBeUndefined()
  })

  it('bắt đầu dùng kho: openingPosted theo phiếu DK đã ghi sổ; null khi đủ 5 bước', async () => {
    const now = new Date()
    const range = resolveRange('month', undefined, undefined, now)
    const real = await loadOverview(payload, range, now)
    const openings = await payload.count({
      collection: 'inventory-vouchers',
      where: { and: [{ type: { equals: 'opening' } }, { status: { equals: 'posted' } }] },
      overrideAccess: true,
    })
    if (real.onboarding) expect(real.onboarding.openingPosted).toBe(openings.totalDocs > 0)
    else expect(openings.totalDocs).toBeGreaterThan(0)

    // Cửa hàng mới (CSDL dùng chung có thể đã có phiếu DK): không phiếu, không nhà cung cấp, chưa khóa sổ.
    const empty = new Proxy(payload, {
      get: (t, k) => {
        if (k === 'count')
          return async (args: { collection: string }) =>
            args.collection === 'inventory-vouchers' || args.collection === 'suppliers'
              ? { totalDocs: 0 }
              : t.count(args as never)
        if (k === 'findGlobal')
          return async (args: { slug: string }) => ({
            ...(await t.findGlobal(args as never)),
            lockedThrough: null,
          })
        return (t as never)[k]
      },
    })
    const fresh: Overview = await loadOverview(empty, range, now)
    expect(fresh.onboarding).toEqual({
      openingPosted: false,
      hasSupplier: false,
      hasPurchase: false,
      hasStocktake: false,
      hasLock: false,
    })
    expect(fresh.lockedThrough).toBeNull()

    // Đủ cả 5 bước thì không còn khối "Bắt đầu dùng kho".
    const done = new Proxy(payload, {
      get: (t, k) => {
        if (k === 'count') return async () => ({ totalDocs: 1 })
        if (k === 'findGlobal')
          return async (args: { slug: string }) => ({
            ...(await t.findGlobal(args as never)),
            lockedThrough: '2001-01-31T12:00:00.000Z',
          })
        return (t as never)[k]
      },
    })
    const all = await loadOverview(done, range, now)
    expect(all.onboarding).toBeNull()
    expect(all.lockedThrough).toBe('2001-01-31')
  })
})
