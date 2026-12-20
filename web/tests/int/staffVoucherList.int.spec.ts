import { createLocalReq, getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'
import { cancelVoucher, postVoucher } from '@/lib/inventory/vouchers'
import { loadVoucherList, type VoucherQuery } from '@/lib/staff/voucherList'
import type { User } from '@/payload-types'
import { dayOnly, newProduct, postPurchase, vnDayAgo, type StaffUser } from '../helpers/inventory'

let payload: Payload
let user: StaffUser
let supplierA: { id: number; name: string }
let ids: { nmDraft: number; nmPosted: number; xh: number }
const run = Date.now().toString(36)
const today = vnDayAgo(0)
const invoiceNo = `HD-${run}`
const LONG_REASON = `Hỏng do ngấm nước ${run} `.padEnd(90, 'x')

const base = (over: Partial<VoucherQuery> = {}): VoucherQuery => ({ status: 'all', from: today, to: today, page: 1, pageSize: 25, ...over })

// CSDL kiểm thử dùng chung với các bộ test khác: số đếm so trước/sau khi tạo 3 phiếu, không so số tuyệt đối.
describe('loadVoucherList', () => {
  let before: Awaited<ReturnType<typeof loadVoucherList>>
  let beforePurchase: Awaited<ReturnType<typeof loadVoucherList>>

  beforeAll(async () => {
    payload = await getPayload({ config })
    const u = await payload.create({
      collection: 'users',
      data: { email: `vlist-${run}@test.local`, password: 'Passw0rd!x', name: 'Kế toán' },
    })
    user = { id: u.id, collection: 'users' }
    const s = await payload.create({ collection: 'suppliers', data: { name: `NCC A ${run}` }, overrideAccess: true })
    supplierA = { id: s.id, name: s.name }

    before = await loadVoucherList(payload, base())
    beforePurchase = await loadVoucherList(payload, base({ type: 'purchase' }))

    const p1 = await newProduct(payload)
    const p2 = await newProduct(payload)
    // 1. NM nháp, hai dòng.
    const nmDraft = await payload.create({
      collection: 'inventory-vouchers',
      data: {
        type: 'purchase',
        status: 'draft',
        supplier: supplierA.id,
        docDate: dayOnly(today),
        lines: [
          { product: p1.id, qty: 2, unitCost: 100000, vatRate: 10 },
          { product: p2.id, qty: 1, unitCost: 50000, vatRate: 10 },
        ],
      } as never,
      user,
      overrideAccess: false,
    })
    // 2. NM đã ghi sổ của nhà cung cấp A, có số hóa đơn.
    const nmPosted = await postPurchase(payload, user, [{ product: p1.id, qty: 5, unitCost: 100000, vatRate: 10 }], today, {
      supplier: supplierA.id,
      invoiceNo,
    })
    // 3. XH ghi sổ rồi hủy.
    const xh = await payload.create({
      collection: 'inventory-vouchers',
      data: { type: 'write_off', status: 'draft', reason: LONG_REASON, docDate: dayOnly(today), lines: [{ product: p1.id, qty: 1 }] } as never,
      user,
      overrideAccess: false,
    })
    const req = await createLocalReq({ user: user as User & { collection: 'users' }, context: { skipRevalidate: true } }, payload)
    await postVoucher(req, xh.id)
    await cancelVoucher(req, xh.id, 'Ghi nhầm')
    ids = { nmDraft: nmDraft.id, nmPosted: nmPosted.id, xh: xh.id }
  })

  it('đếm theo trạng thái: thêm 1 nháp, 1 đã ghi sổ, 1 đã hủy', async () => {
    const after = await loadVoucherList(payload, base())
    const delta = Object.fromEntries(
      (['all', 'draft', 'posted', 'cancelled'] as const).map((k) => [k, after.counts[k] - before.counts[k]]),
    )
    expect(delta).toEqual({ all: 3, draft: 1, posted: 1, cancelled: 1 })
    expect(after.total - before.total).toBe(3)
  })

  it('lọc loại Nhập mua: counts.all thêm 2; counts không theo trạng thái đang chọn', async () => {
    const after = await loadVoucherList(payload, base({ type: 'purchase' }))
    expect(after.counts.all - beforePurchase.counts.all).toBe(2)
    expect(after.rows.every((r) => r.type === 'purchase')).toBe(true)
    // Đang ở tab Nháp: bảng chỉ có nháp, nhưng số trên các tab vẫn tính mọi trạng thái.
    const drafts = await loadVoucherList(payload, base({ type: 'purchase', status: 'draft' }))
    expect(drafts.counts).toEqual(after.counts)
    expect(drafts.rows.every((r) => r.status === 'draft')).toBe(true)
    expect(drafts.total).toBe(after.counts.draft)
  })

  it('tìm theo số hóa đơn ra đúng phiếu nhập, party là tên nhà cung cấp', async () => {
    const { rows, total } = await loadVoucherList(payload, base({ q: invoiceNo }))
    expect(total).toBe(1)
    expect(rows[0]).toMatchObject({ id: ids.nmPosted, type: 'purchase', status: 'posted', party: supplierA.name, lineCount: 1, docDate: today })
    expect(rows[0].code).toMatch(/^NM-\d{4}-\d{4}$/)
    // Tổng của server: 5 × 100.000 + 10% VAT.
    expect(rows[0].total).toBe(550000)
    // Tìm theo số phiếu cũng ra.
    const byCode = await loadVoucherList(payload, base({ q: rows[0].code!.toLowerCase() }))
    expect(byCode.rows.map((r) => r.id)).toEqual([ids.nmPosted])
  })

  it('số dòng, phiếu nháp chưa có số, lọc nhà cung cấp và phân trang', async () => {
    const all = await loadVoucherList(payload, base({ supplierId: supplierA.id }))
    expect(all.total).toBe(2)
    // Mới nhất trước: cùng ngày thì phiếu tạo sau đứng trước.
    expect(all.rows.map((r) => r.id)).toEqual([ids.nmPosted, ids.nmDraft])
    const draft = all.rows[1]
    expect(draft).toMatchObject({ code: null, status: 'draft', lineCount: 2, party: supplierA.name, total: 275000 })
    expect(Date.parse(draft.updatedAt)).not.toBeNaN()

    const page1 = await loadVoucherList(payload, base({ supplierId: supplierA.id, pageSize: 1 }))
    const page2 = await loadVoucherList(payload, base({ supplierId: supplierA.id, pageSize: 1, page: 2 }))
    expect(page1.total).toBe(2)
    expect(page2.total).toBe(2)
    expect([...page1.rows, ...page2.rows].map((r) => r.id)).toEqual([ids.nmPosted, ids.nmDraft])
  })

  it('xuất hủy: party là lý do cắt 60 ký tự, không có tổng tiền; tìm không khớp thì rỗng', async () => {
    const { rows } = await loadVoucherList(payload, base({ type: 'write_off', status: 'cancelled' }))
    const xh = rows.find((r) => r.id === ids.xh)
    expect(xh).toBeDefined()
    expect(xh!.party!.length).toBeLessThanOrEqual(60)
    expect(xh!.party!.startsWith(`Hỏng do ngấm nước ${run}`)).toBe(true)
    expect(xh!.party!.endsWith('…')).toBe(true)
    expect(xh!.total).toBeNull()
    expect(xh!.lineCount).toBe(1)

    const none = await loadVoucherList(payload, base({ q: `khong-co-${run}` }))
    expect(none).toMatchObject({ rows: [], total: 0, counts: { all: 0, draft: 0, posted: 0, cancelled: 0 } })
  })

  it('kỳ ngày: phiếu hôm nay không nằm trong kỳ hôm qua; ký tự % trong q không khớp tất cả', async () => {
    const yesterday = vnDayAgo(1)
    const y = await loadVoucherList(payload, base({ from: yesterday, to: yesterday, supplierId: supplierA.id }))
    expect(y.total).toBe(0)
    const pct = await loadVoucherList(payload, base({ q: '%' }))
    expect(pct.total).toBe(0)
  })
})
