import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { vatRateOn, vatRowsOf } from '@/lib/inventory/vat'
import { vnDay } from '@/lib/inventory/voucherTypes'

let payload: Payload
let user: Record<string, unknown> & { id: number; collection: 'users' }
let savedVatRates: unknown
const run = Date.now().toString(36)
let seq = 0

const POSTED_LOCKED = 'Phiếu đã ghi sổ, không sửa được. Hủy phiếu rồi chép thành phiếu mới.'
// A Payload dayOnly value for the Vietnam day `daysAgo` before today (the admin picker stores 12:00 UTC).
const vnDate = (daysAgo = 0) => `${vnDay(new Date(Date.now() - daysAgo * 86400_000))}T12:00:00.000Z`

const product = (over: Record<string, unknown> = {}) =>
  payload.create({
    collection: 'products',
    data: { name: `KS ${run}-${seq}`, sku: `KS-${run}-${seq++}`, price: 100000, status: 'published', ...over } as never,
    overrideAccess: true,
    context: { skipRevalidate: true },
  })

// Staff-made draft. docDate and status come from their defaults, which the generated create type does not know.
const draftVoucher = (data: Record<string, unknown>) => payload.create({ collection: 'inventory-vouchers', data: data as never, user, overrideAccess: false })

const tableFromSettings = async () =>
  vatRowsOf((await payload.findGlobal({ slug: 'site-settings', depth: 0, overrideAccess: true })).vatRates)

const movementsOf = async (productId: number) =>
  (await payload.find({ collection: 'stock-movements', where: { product: { equals: productId } }, overrideAccess: true, pagination: false })).docs

describe('kho schema: suppliers, vouchers, product and order fields, lock date', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    const u = await payload.create({ collection: 'users', data: { email: `ks-${run}@test.local`, password: 'Passw0rd!x', name: 'KS' } })
    user = { ...u, collection: 'users' } as typeof user
    // Seed the same table the migration writes, so "trống thì theo bảng" is told apart from the built-in fallback.
    savedVatRates = (await payload.findGlobal({ slug: 'site-settings', depth: 0, overrideAccess: true })).vatRates
    await payload.updateGlobal({
      slug: 'site-settings',
      data: { vatRates: [{ from: '2025-07-01T12:00:00.000Z', rate: 8 }, { from: '2027-01-01T12:00:00.000Z', rate: 10 }] },
      overrideAccess: true,
    })
  })
  afterAll(async () => {
    await payload.updateGlobal({ slug: 'site-settings', data: { vatRates: (savedVatRates ?? []) as never, lockedThrough: null }, overrideAccess: true })
  })

  it('a staff-made purchase draft computes its totals and has no code yet', async () => {
    const p = await product()
    const supplier = await payload.create({ collection: 'suppliers', data: { name: `NCC ${run}`, taxCode: '0312345678' }, user, overrideAccess: false })
    const v = await draftVoucher({
      type: 'purchase',
      supplier: supplier.id,
      invoiceSymbol: '1C26TAA',
      invoiceNo: '123',
      lines: [{ product: p.id, qty: 2, unitCost: 1_000_000, vatRate: 10 }],
    })
    expect(v).toMatchObject({ status: 'draft', amount: 2_000_000, vatAmount: 200_000, total: 2_200_000 })
    expect(v.code ?? null).toBeNull()
    expect(vnDay(v.docDate)).toBe(vnDay(new Date()))
  })

  it('VAT is rounded per rate, and an empty line rate comes from the product, else from the table on docDate', async () => {
    const [a, b] = await Promise.all([product(), product()])
    const two = await draftVoucher({
      type: 'purchase',
      lines: [
        { product: a.id, qty: 2, unitCost: 1_000_000, vatRate: 10 },
        { product: b.id, qty: 1, unitCost: 500_000, vatRate: 8 },
      ],
    })
    expect(two).toMatchObject({ amount: 2_500_000, vatAmount: 240_000, total: 2_740_000 })

    const rated = await product({ vatRate: 5 })
    const plain = await product()
    const docDate = '2026-11-20T12:00:00.000Z'
    const filled = await draftVoucher({
      type: 'purchase',
      docDate,
      lines: [
        { product: rated.id, qty: 1, unitCost: 100_000 },
        { product: plain.id, qty: 3, unitCost: 333_333 },
      ],
    })
    const fromTable = vatRateOn(await tableFromSettings(), new Date(docDate))
    expect(fromTable).toBe(8) // the seeded table, not the built-in 10
    expect(filled.lines.map((l) => l.vatRate)).toEqual([5, fromTable])
    // 999 999 at 8 % = 79 999.92 → 80 000; 100 000 at 5 % = 5 000.
    expect(filled).toMatchObject({ amount: 1_099_999, vatAmount: 85_000, total: 1_184_999 })
  })

  it('a posted voucher cannot be edited or deleted, not even with overrideAccess', async () => {
    const p = await product()
    const v = await draftVoucher({ type: 'write_off', reason: 'Vỡ', lines: [{ product: p.id, qty: 1 }] })
    const posted = await payload.update({
      collection: 'inventory-vouchers',
      id: v.id,
      data: { status: 'posted', code: `XH-${run}`, postedAt: new Date().toISOString() },
      overrideAccess: true,
      context: { voucherService: true },
    })
    expect(posted.status).toBe('posted')

    await expect(payload.update({ collection: 'inventory-vouchers', id: v.id, data: { reason: 'Mất' }, overrideAccess: true })).rejects.toMatchObject({
      data: { errors: [{ message: POSTED_LOCKED }] },
    })
    await expect(payload.delete({ collection: 'inventory-vouchers', id: v.id, overrideAccess: true })).rejects.toThrow(/Phiếu đã ghi sổ/)
    await expect(payload.update({ collection: 'inventory-vouchers', id: v.id, data: { reason: 'Mất' }, user, overrideAccess: false })).rejects.toThrow()
    const after = await payload.findByID({ collection: 'inventory-vouchers', id: v.id, overrideAccess: true })
    expect(after).toMatchObject({ status: 'posted', reason: 'Vỡ' })
  })

  it('a voucher cannot be marked posted outside the voucher service, and a draft can be deleted', async () => {
    const p = await product()
    const v = await draftVoucher({ type: 'write_off', lines: [{ product: p.id, qty: 1 }] })
    // Staff input to status is dropped by field access; server code without the service context is refused.
    const staff = await payload.update({ collection: 'inventory-vouchers', id: v.id, data: { status: 'posted' }, user, overrideAccess: false })
    expect(staff.status).toBe('draft')
    await expect(payload.update({ collection: 'inventory-vouchers', id: v.id, data: { status: 'posted' }, overrideAccess: true })).rejects.toThrow()
    await payload.delete({ collection: 'inventory-vouchers', id: v.id, user, overrideAccess: false })
    expect((await payload.count({ collection: 'inventory-vouchers', where: { id: { equals: v.id } }, overrideAccess: true })).totalDocs).toBe(0)
  })

  it('staff cannot change stockQty, avgCost or stockValue through a product write', async () => {
    const p = await product({ stockQty: 5 })
    const updated = await payload.update({
      collection: 'products',
      id: p.id,
      data: { stockQty: 99, avgCost: 1, stockValue: 1 } as never,
      user,
      overrideAccess: false,
      context: { skipRevalidate: true },
    })
    expect(updated).toMatchObject({ stockQty: 5, avgCost: 0, stockValue: 0 })
    expect((await movementsOf(p.id)).map((m) => m.qtyChange)).toEqual([5])

    const made = await payload.create({
      collection: 'products',
      data: { name: `KS new ${run}`, sku: `KS-NEW-${run}`, price: 1, status: 'draft', stockQty: 7, avgCost: 1, stockValue: 1 } as never,
      user,
      overrideAccess: false,
      context: { skipRevalidate: true },
    })
    expect(made).toMatchObject({ stockQty: 0, avgCost: 0, stockValue: 0 })
    expect(await movementsOf(made.id)).toEqual([])

    // Server code with overrideAccess is refused too, for every ledger-owned number.
    for (const [field, message] of [
      ['stockQty', 'Tồn kho chỉ đổi qua phiếu kho'],
      ['avgCost', 'Giá vốn chỉ đổi qua phiếu kho'],
      ['stockValue', 'Giá trị tồn chỉ đổi qua phiếu kho'],
    ] as const) {
      await expect(
        payload.update({ collection: 'products', id: p.id, data: { [field]: 7 } as never, overrideAccess: true, context: { skipRevalidate: true } }),
      ).rejects.toMatchObject({ data: { errors: [{ message }] } })
    }
    await expect(product({ avgCost: 5 })).rejects.toMatchObject({ data: { errors: [{ message: 'Giá vốn chỉ đổi qua phiếu kho' }] } })
    expect(await payload.findByID({ collection: 'products', id: p.id, depth: 0, overrideAccess: true })).toMatchObject({ stockQty: 5, avgCost: 0, stockValue: 0 })
  })

  it('product vatRate accepts only empty, 0, 5, 8 or 10', async () => {
    await expect(product({ vatRate: 7 })).rejects.toThrow()
    expect((await product({ vatRate: 0 })).vatRate).toBe(0)
    expect((await product()).vatRate ?? null).toBeNull()
  })

  it('order lines snapshot the VAT rate once: product rate, else the table now', async () => {
    const rated = await product({ vatRate: 5 })
    const plain = await product()
    const line = (id: number) => ({ product: id, nameSnapshot: 'x', unitPrice: 100000, qty: 1 })
    const o = await payload.create({
      collection: 'orders',
      data: { source: 'store', customerName: 'Khách', payment: 'cod', lines: [line(rated.id), line(plain.id)] } as never,
      overrideAccess: true,
    })
    const expected = vatRateOn(await tableFromSettings(), new Date())
    expect(o.lines.map((l) => l.vatRate)).toEqual([5, expected])

    // Later changes to the product or the table do not touch a line that already has its rate.
    await payload.update({ collection: 'products', id: rated.id, data: { vatRate: 10 }, overrideAccess: true, context: { skipRevalidate: true } })
    const resent = await payload.update({
      collection: 'orders',
      id: o.id,
      data: { lines: o.lines.map((l) => ({ id: l.id, product: l.product, nameSnapshot: l.nameSnapshot, unitPrice: l.unitPrice, qty: l.qty })) } as never,
      overrideAccess: true,
    })
    expect(resent.lines.map((l) => l.vatRate)).toEqual([5, expected])

    // A line whose product changes takes the new product's rate, not the old one Payload fills in from the saved row.
    const zero = await product({ vatRate: 0 })
    const swapped = await payload.update({
      collection: 'orders',
      id: o.id,
      data: { lines: resent.lines.map((l, i) => ({ id: l.id, product: i === 0 ? zero.id : l.product, nameSnapshot: l.nameSnapshot, unitPrice: l.unitPrice, qty: l.qty })) } as never,
      overrideAccess: true,
    })
    expect(swapped.lines.map((l) => l.vatRate)).toEqual([0, expected])

    // A rate sent by server code must still be one of the legal rates.
    await expect(
      payload.create({
        collection: 'orders',
        data: { source: 'store', customerName: 'Khách', payment: 'cod', lines: [{ ...line(plain.id), vatRate: 7 }] } as never,
        overrideAccess: true,
      }),
    ).rejects.toThrow()
  })

  it('lockedThrough only accepts yesterday or earlier, and the public never reads it or the VAT table', async () => {
    await expect(payload.updateGlobal({ slug: 'site-settings', data: { lockedThrough: vnDate(0) }, overrideAccess: true })).rejects.toMatchObject({
      data: { errors: [{ message: 'Chỉ khóa sổ được đến hôm qua' }] },
    })
    const saved = await payload.updateGlobal({ slug: 'site-settings', data: { lockedThrough: vnDate(1) }, overrideAccess: true })
    expect(vnDay(saved.lockedThrough as string)).toBe(vnDay(new Date(Date.now() - 86400_000)))

    const pub = await payload.findGlobal({ slug: 'site-settings', depth: 0, overrideAccess: false })
    expect(pub).not.toHaveProperty('lockedThrough')
    // Payload shows a hidden array field as []: the rows seeded in beforeAll must not come through.
    expect((await tableFromSettings()).length).toBe(2)
    expect(pub.vatRates ?? []).toEqual([])

    await payload.updateGlobal({ slug: 'site-settings', data: { lockedThrough: null }, overrideAccess: true })
  })
})
