import { describe, expect, it } from 'vitest'

import {
  addPasted,
  addProduct,
  canSave,
  emptyState,
  fromDoc,
  lineTotal,
  postWarnings,
  removeLine,
  setFields,
  stocktakeDiff,
  toPayload,
  totals,
  uncounted,
  updateLine,
  errorText,
  voucherTitle,
  type EditorLine,
  type EditorState,
} from '@/components/staff/views/voucher/editorState'
import { pinRow, pinView, visibleLines } from '@/components/staff/views/voucher/LineGrid'
import type { ProductIndexItem } from '@/lib/staff/productIndex'
import type { VoucherDoc } from '@/lib/staff/voucherDoc'

const item = (id: number, sku: string, over: Partial<ProductIndexItem> = {}): ProductIndexItem => ({
  id,
  sku,
  name: `Hàng ${sku}`,
  stockQty: 0,
  avgCost: 0,
  vatRate: null,
  lastCost: null,
  price: null,
  ...over,
})

const line = (over: Partial<EditorLine> = {}): EditorLine => ({
  key: 'p1',
  productId: 1,
  sku: 'A',
  name: 'Hàng A',
  stockQty: 0,
  avgCost: 0,
  qty: null,
  unitCost: null,
  vatRate: null,
  note: '',
  ...over,
})

const G304 = item(1, 'G304-BK', { stockQty: 4, avgCost: 600000, vatRate: 8, lastCost: 615000 })

describe('addProduct', () => {
  it('cùng mã hai lần: một dòng, số lượng 2, tiêu điểm vào dòng đó', () => {
    const s0 = emptyState('purchase', '2026-12-21')
    const a = addProduct(s0, G304)
    expect(a.state.lines).toHaveLength(1)
    expect(a.state.lines[0].qty).toBe(1)
    const b = addProduct(a.state, G304)
    expect(b.state.lines).toHaveLength(1)
    expect(b.focusKey).toBe(a.focusKey)
    expect(b.focusKey).toBe(b.state.lines[0].key)
    expect(b.state.lines[0].qty).toBe(2)
    // Dòng có số lượng trống (chọn sẵn từ Tồn kho) thì gõ mã lần nữa thành 1.
    const blank = updateLine(b.state, b.focusKey, { qty: null })
    expect(addProduct(blank, G304).state.lines[0].qty).toBe(1)
  })

  it('mã mới ở phiếu nhập mua lấy giá nhập gần nhất và thuế suất của sản phẩm', () => {
    const { state } = addProduct(emptyState('purchase', '2026-12-21'), G304)
    expect(state.lines[0]).toMatchObject({ productId: 1, sku: 'G304-BK', unitCost: 615000, vatRate: 8, stockQty: 4, avgCost: 600000 })
  })

  it('phiếu không có giá (xuất hủy) không điền đơn giá, thuế suất', () => {
    const { state } = addProduct(emptyState('write_off', '2026-12-21'), G304)
    expect(state.lines[0]).toMatchObject({ unitCost: null, vatRate: null })
  })

  it('tồn đầu kỳ điền sẵn giá vốn bình quân, không có thuế suất', () => {
    const { state } = addProduct(emptyState('opening', '2026-12-21'), G304)
    expect(state.lines[0]).toMatchObject({ unitCost: 600000, vatRate: null })
  })
})

describe('lineTotal, totals', () => {
  it('thành tiền = số lượng × đơn giá; loại không có giá thì null', () => {
    expect(lineTotal('purchase', line({ qty: 10, unitCost: 620000 }))).toBe(6200000)
    expect(lineTotal('write_off', line({ qty: 10, unitCost: 620000 }))).toBeNull()
    expect(lineTotal('purchase', line({ qty: null, unitCost: 620000 }))).toBeNull()
  })

  it('thuế làm tròn một lần cho mỗi thuế suất, dòng trống thuế suất theo mặc định', () => {
    const s: EditorState = {
      ...emptyState('purchase', '2026-12-21'),
      lines: [line({ key: 'a', qty: 3, unitCost: 333, vatRate: 8 }), line({ key: 'b', productId: 2, qty: 1, unitCost: 1001, vatRate: null })],
    }
    // 999 × 8% = 79,92 → 80; 1001 × 10% = 100,1 → 100.
    expect(totals(s, 10)).toEqual({ amount: 2000, vatAmount: 180, total: 2180 })
  })

  it('phiếu không có thuế: không tính VAT', () => {
    const s: EditorState = { ...emptyState('opening', '2026-12-21'), lines: [line({ qty: 2, unitCost: 1500, vatRate: 10 })] }
    expect(totals(s, 10)).toEqual({ amount: 3000, vatAmount: 0, total: 3000 })
  })
})

describe('kiểm kê', () => {
  it('stocktakeDiff: tồn 10, đếm 7 → thiếu 3', () => {
    expect(stocktakeDiff(line({ stockQty: 10, qty: 7, avgCost: 1000 }))).toEqual({ diff: -3, value: -3000, label: 'Thiếu' })
    expect(stocktakeDiff(line({ stockQty: 10, qty: 12, avgCost: 1000 }))).toEqual({ diff: 2, value: 2000, label: 'Thừa' })
    expect(stocktakeDiff(line({ stockQty: 10, qty: 10, avgCost: 1000 }))).toEqual({ diff: 0, value: 0, label: 'Khớp' })
  })

  const index = [item(3, 'C', { stockQty: 2 }), item(1, 'A', { stockQty: 5 }), item(2, 'B', { stockQty: -1 }), item(4, 'D', { stockQty: 0 })]
  const kk: EditorState = { ...emptyState('stocktake', '2026-12-21'), lines: [line({ productId: 1, sku: 'A', stockQty: 5, qty: 5 })] }

  it('uncounted: mã có tồn khác 0 chưa có trên phiếu, theo SKU', () => {
    expect(uncounted(kk, index).map((p) => p.sku)).toEqual(['B', 'C'])
  })

  it('postWarnings nhắc số mã có tồn chưa đếm; loại khác không nhắc', () => {
    expect(postWarnings(kk, index)).toEqual(['Còn 2 mã có tồn chưa đếm. Các mã này giữ nguyên tồn.'])
    expect(postWarnings({ ...kk, lines: [...kk.lines, line({ key: 'b', productId: 2 }), line({ key: 'c', productId: 3 })] }, index)).toEqual([])
    expect(postWarnings({ ...kk, type: 'purchase' }, index)).toEqual([])
  })
})

describe('canSave', () => {
  it('cần ít nhất một dòng, mọi dòng có số lượng', () => {
    expect(canSave(emptyState('purchase', '2026-12-21'))).toEqual({ ok: false, reason: 'Phiếu chưa có dòng nào' })
    const s = { ...emptyState('write_off', '2026-12-21'), lines: [line({ qty: 1 }), line({ key: 'b', qty: null })] }
    expect(canSave(s)).toEqual({ ok: false, reason: 'Dòng 2 chưa có số lượng' })
    expect(canSave({ ...s, lines: [line({ qty: 1 })] })).toEqual({ ok: true })
  })

  it('số lượng âm, thuế suất ngoài 0/5/8/10 bị chặn trước khi gửi', () => {
    expect(canSave({ ...emptyState('write_off', '2026-12-21'), lines: [line({ qty: -1 })] }).ok).toBe(false)
    const bad = canSave({ ...emptyState('purchase', '2026-12-21'), lines: [line({ qty: 1, unitCost: 5, vatRate: 7 })] })
    expect(bad).toEqual({ ok: false, reason: 'Dòng 1: thuế suất chỉ nhận 0, 5, 8 hoặc 10' })
  })
})

describe('toPayload', () => {
  it('thân REST: không có status, code, amount, total; ngày theo 12:00 UTC như ô ngày của Payload', () => {
    const { state } = addProduct(setFields(emptyState('purchase', '2026-12-20'), { supplierId: 7, invoiceNo: '0001234', invoiceDate: '2026-12-19' }), G304)
    const body = toPayload(updateLine(state, state.lines[0].key, { qty: 10 }))
    expect(body).not.toHaveProperty('status')
    expect(body).not.toHaveProperty('code')
    expect(body).not.toHaveProperty('amount')
    expect(body).not.toHaveProperty('vatAmount')
    expect(body).not.toHaveProperty('total')
    expect(body).toMatchObject({
      type: 'purchase',
      docDate: '2026-12-20T12:00:00.000Z',
      supplier: 7,
      invoiceNo: '0001234',
      invoiceSymbol: null,
      invoiceDate: '2026-12-19T12:00:00.000Z',
      lines: [{ product: 1, qty: 10, unitCost: 615000, vatRate: 8, note: null }],
    })
  })
})

describe('dirty', () => {
  it('thành true sau mọi thay đổi', () => {
    const s0 = emptyState('purchase', '2026-12-21')
    expect(s0.dirty).toBe(false)
    const clean = (s: EditorState) => ({ ...s, dirty: false })
    const a = addProduct(s0, G304).state
    expect(a.dirty).toBe(true)
    expect(updateLine(clean(a), a.lines[0].key, { qty: 3 }).dirty).toBe(true)
    expect(removeLine(clean(a), a.lines[0].key).dirty).toBe(true)
    expect(setFields(clean(a), { reason: 'x' }).dirty).toBe(true)
    expect(addPasted(clean(a), [{ productId: 2, sku: 'K120', name: 'K120', qty: 2, unitCost: 5 }], [G304, item(2, 'K120')]).dirty).toBe(true)
  })
})

describe('addPasted', () => {
  it('dòng dán: mã mới thêm dòng, mã đã có thì đặt số lượng và đơn giá theo bản dán', () => {
    const a = addProduct(emptyState('purchase', '2026-12-21'), G304).state
    const s = addPasted(
      a,
      [
        { productId: 1, sku: 'G304-BK', name: 'G304', qty: 5, unitCost: 600000 },
        { productId: 2, sku: 'K120', name: 'K120', qty: 2, unitCost: 150000 },
      ],
      [G304, item(2, 'K120', { vatRate: 10 })],
    )
    expect(s.lines.map((l) => [l.sku, l.qty, l.unitCost, l.vatRate])).toEqual([
      ['G304-BK', 5, 600000, 8],
      ['K120', 2, 150000, 10],
    ])
  })
})

describe('fromDoc', () => {
  it('phiếu đã lưu thành trạng thái soạn, chưa có thay đổi', () => {
    const doc = {
      id: 9,
      code: null,
      type: 'purchase',
      status: 'draft',
      docDate: '2026-12-20',
      supplier: { id: 7, name: 'Tấn Hưng' },
      invoiceSymbol: '1C26TTH',
      invoiceNo: null,
      invoiceDate: null,
      sourceVoucher: null,
      order: null,
      reason: null,
      lines: [{ productId: 1, sku: 'G304-BK', name: 'G304', qty: 3, unitCost: 1000, vatRate: 8, note: null, stockQty: 4, avgCost: 600 }],
      amount: 3000,
      vatAmount: 240,
      total: 3240,
      history: [],
      movements: [],
    } satisfies VoucherDoc
    const s = fromDoc(doc)
    expect(s).toMatchObject({ type: 'purchase', docDate: '2026-12-20', supplierId: 7, invoiceSymbol: '1C26TTH', invoiceNo: '', dirty: false })
    expect(s.lines[0]).toMatchObject({ productId: 1, qty: 3, unitCost: 1000, vatRate: 8, note: '', stockQty: 4 })
  })
})

describe('voucherTitle, errorText', () => {
  it('tên phiếu theo loại', () => {
    expect(voucherTitle('purchase')).toBe('Phiếu nhập mua')
    expect(voucherTitle('opening')).toBe('Phiếu tồn đầu kỳ')
    expect(voucherTitle('stocktake')).toBe('Phiếu kiểm kê')
  })

  it('lời báo lỗi: { error } của endpoint phiếu, lỗi từng trường của Payload, không có thì câu mặc định', () => {
    expect(errorText({ error: 'Thiếu nhà cung cấp' }, 'x')).toBe('Thiếu nhà cung cấp')
    const payload = { errors: [{ message: 'The following field is invalid: status', data: { errors: [{ message: 'Phiếu đã ghi sổ, không sửa được.', path: 'status' }] } }] }
    expect(errorText(payload, 'x')).toBe('Phiếu đã ghi sổ, không sửa được.')
    expect(errorText({ errors: [{ message: 'Bạn không có quyền.' }] }, 'x')).toBe('Bạn không có quyền.')
    expect(errorText({ error: 'unauthorized' }, 'Lưu không được')).toBe('Lưu không được')
    expect(errorText(null, 'Lưu không được')).toBe('Lưu không được')
  })
})

describe('lưới kiểm kê: dòng đã hiện trong tab Khớp/Thừa/Thiếu không biến mất khi đang gõ', () => {
  const kk = [line({ key: 'a', productId: 1, sku: 'A', stockQty: 15, qty: 15 }), line({ key: 'b', productId: 2, sku: 'B', stockQty: 5, qty: 3 })]

  it('chọn tab Khớp: chốt dòng khớp; gõ "1" (lệch) dòng vẫn hiện; đổi tab thì lọc theo số mới', () => {
    const view = pinView('stocktake', kk, 'match', '')
    expect(visibleLines('stocktake', kk, view).map((r) => r.line.key)).toEqual(['a'])
    const typing = kk.map((l) => (l.key === 'a' ? { ...l, qty: 1 } : l))
    expect(visibleLines('stocktake', typing, view).map((r) => r.line.key)).toEqual(['a'])
    expect(visibleLines('stocktake', typing, pinView('stocktake', typing, 'match', '')).map((r) => r.line.key)).toEqual([])
    expect(visibleLines('stocktake', typing, pinView('stocktake', typing, 'under', '')).map((r) => r.line.key)).toEqual(['a', 'b'])
  })

  it('xóa trắng số đếm: dòng đã chốt vẫn hiện (không có số thì vốn không thuộc tab nào)', () => {
    const view = pinView('stocktake', kk, 'under', '')
    const cleared = kk.map((l) => (l.key === 'b' ? { ...l, qty: null } : l))
    expect(visibleLines('stocktake', cleared, view).map((r) => r.line.key)).toEqual(['b'])
  })

  it('dòng dán vào sau lúc chốt (vào tab Khớp): bấm vào ô thì chốt thêm, gõ số lệch vẫn hiện', () => {
    const view = pinView('stocktake', kk, 'match', '')
    // Dán từ Excel: mã C có số đếm bằng tồn, vào tab Khớp nhưng chưa có trong phần đã chốt.
    const pasted = [...kk, line({ key: 'c', productId: 3, sku: 'C', stockQty: 8, qty: 8 })]
    expect(visibleLines('stocktake', pasted, view).map((r) => r.line.key)).toEqual(['a', 'c'])
    const focused = pinRow(view, 'c')
    const typing = pasted.map((l) => (l.key === 'c' ? { ...l, qty: 1 } : l))
    expect(visibleLines('stocktake', typing, view).map((r) => r.line.key)).toEqual(['a'])
    expect(visibleLines('stocktake', typing, focused).map((r) => r.line.key)).toEqual(['a', 'c'])
    // Đã chốt rồi, hoặc tab không chốt: giữ nguyên view.
    expect(pinRow(focused, 'c')).toBe(focused)
    const all = pinView('stocktake', kk, 'all', '')
    expect(pinRow(all, 'c')).toBe(all)
  })

  it('tab Tất cả và loại phiếu khác không chốt', () => {
    expect(pinView('stocktake', kk, 'all', '').pinned).toBeUndefined()
    expect(pinView('purchase', kk, 'match', '').pinned).toBeUndefined()
  })
})
