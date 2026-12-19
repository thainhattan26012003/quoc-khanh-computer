import { describe, expect, it } from 'vitest'

import {
  type Balance,
  type ChainRow,
  type MovementKind,
  type OrderCost,
  replayChain,
  roundVnd,
  sortChain,
} from '@/lib/inventory/valuation'

const ZERO: Balance = { qty: 0, value: 0, avg: 0 }

// Mỗi dòng dựng ra có id lớn hơn và occurredAt muộn hơn dòng trước một phút.
let seq = 0
const minute = (n: number) => new Date(Date.UTC(2026, 11, 1, 0, n)).toISOString()

function mk(kind: MovementKind, fields: Partial<ChainRow> = {}): ChainRow {
  seq += 1
  return {
    id: seq,
    kind,
    occurredAt: minute(seq),
    qtyChange: 0,
    targetQty: null,
    unitCost: null,
    orderId: null,
    ...fields,
  }
}

const purchase = (q: number, unitCost: number) => mk('purchase', { qtyChange: q, unitCost })
const purchaseReturn = (q: number, unitCost: number) => mk('purchase_return', { qtyChange: q, unitCost })
const sale = (q: number, orderId: number | null = null) => mk('sale', { qtyChange: q, orderId })
const restore = (q: number, orderId: number | null) => mk('cancel_restore', { qtyChange: q, orderId })
const customerReturn = (q: number, orderId: number | null) =>
  mk('customer_return', { qtyChange: q, orderId })
const writeOff = (q: number) => mk('write_off', { qtyChange: q })
const manual = (q: number) => mk('manual_adjust', { qtyChange: q })
// qtyChange cố ý sai: opening và stocktake phải tính từ targetQty.
const stocktake = (targetQty: number) => mk('stocktake', { targetQty, qtyChange: 999 })
const opening = (targetQty: number, unitCost: number) =>
  mk('opening', { targetQty, unitCost, qtyChange: 999 })

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

/** Chạy chuỗi và kiểm bất biến số lượng, giá trị cho mọi case. */
function run(rows: ChainRow[], start: Balance = ZERO, orderCost: OrderCost = new Map()) {
  const out = replayChain(start, orderCost, rows)

  expect(start.qty + sum(out.rows.map((r) => r.qtyChange))).toBe(out.end.qty)
  expect(start.value + sum(out.rows.map((r) => r.valueChange + r.cogsAdjust))).toBe(out.end.value)

  let qty = start.qty
  let value = start.value
  for (const r of out.rows) {
    for (const money of [r.valueChange, r.cogsAdjust, r.valueAfter]) {
      expect(Number.isInteger(money)).toBe(true)
    }
    qty += r.qtyChange
    value += r.valueChange + r.cogsAdjust
    expect(r.qtyAfter).toBe(qty)
    expect(r.valueAfter).toBe(value)
    if (r.qtyAfter === 0) expect(r.valueAfter).toBe(0)
  }
  expect(out.end.qty).toBe(qty)
  expect(out.end.value).toBe(value)
  return out
}

describe('roundVnd', () => {
  it('làm tròn nửa ra xa số 0, không trả -0', () => {
    expect(roundVnd(100000.5)).toBe(100001)
    expect(roundVnd(-100000.5)).toBe(-100001)
    expect(roundVnd(100000.49)).toBe(100000)
    expect(roundVnd(-0.3)).toBe(0)
    expect(roundVnd(-0)).toBe(0)
  })
})

describe('sortChain', () => {
  it('theo occurredAt rồi id', () => {
    const t1 = '2026-12-01T01:00:00.000Z'
    const t2 = '2026-12-01T02:00:00.000Z'
    const rows = [mk('sale', { id: 5, occurredAt: t2 }), mk('sale', { id: 3, occurredAt: t1 }), mk('sale', { id: 4, occurredAt: t1 })]
    expect(sortChain(rows).map((r) => r.id)).toEqual([3, 4, 5])
    expect(rows.map((r) => r.id)).toEqual([5, 3, 4])
  })

  it('so theo thời điểm thật, không theo chuỗi, khi múi giờ khác nhau', () => {
    const rows = [
      mk('sale', { id: 2, occurredAt: '2026-12-19T08:00:00+07:00' }),
      mk('sale', { id: 1, occurredAt: '2026-12-19T01:00:00.000Z' }),
      mk('sale', { id: 3, occurredAt: '2026-12-19T00:30:00.000Z' }),
    ]
    expect(sortChain(rows).map((r) => r.id)).toEqual([3, 1, 2])
  })

  it('báo lỗi khi occurredAt không đọc được', () => {
    expect(() => sortChain([mk('sale', { occurredAt: 'hôm qua' })])).toThrow()
  })
})

describe('replayChain: các case trong brief', () => {
  it('bình quân', () => {
    const out = run([purchase(10, 100000), purchase(10, 120000), sale(-5)])
    expect(out.rows[2]).toMatchObject({
      valueChange: -550000,
      qtyAfter: 15,
      valueAfter: 1650000,
      unitCost: 110000,
    })
  })

  it('xuất hết dồn lẻ vào dòng cuối', () => {
    const out = run([purchase(2, 100000), purchase(1, 100001), sale(-1), sale(-1), sale(-1)])
    expect(out.rows.slice(2).map((r) => r.valueChange)).toEqual([-100000, -100001, -100000])
    expect(out.rows[4]).toMatchObject({ qtyAfter: 0, valueAfter: 0 })
  })

  it('tồn âm chưa có giá', () => {
    const out = run([sale(-2), purchase(5, 200000)])
    expect(out.rows[0]).toMatchObject({ unitCost: 0, valueChange: 0, costMissing: true, qtyAfter: -2 })
    expect(out.rows[1]).toMatchObject({
      valueChange: 1000000,
      cogsAdjust: -400000,
      valueAfter: 600000,
      avgAfter: 200000,
    })
  })

  it('tồn âm có giá cũ', () => {
    const out = run([purchase(1, 100000), sale(-3), purchase(4, 150000)])
    expect(out.rows[1]).toMatchObject({
      valueChange: -300000,
      qtyAfter: -2,
      valueAfter: -200000,
      costMissing: false,
    })
    expect(out.rows[2]).toMatchObject({ valueChange: 600000, cogsAdjust: -100000, valueAfter: 300000 })
  })

  it('hoàn theo giá vốn đơn', () => {
    const out = run([purchase(10, 100000), sale(-2, 7), purchase(10, 130000), restore(2, 7)])
    expect(out.rows[3]).toMatchObject({
      valueChange: 200000,
      qtyAfter: 20,
      valueAfter: 2300000,
      avgAfter: 115000,
    })
    expect(out.orderCost.get(7)).toEqual({ qty: 0, value: 0 })
  })

  it('kiểm kê đặt số, số chênh tính lại khi bỏ dòng trước', () => {
    const p1 = purchase(10, 100000)
    const p2 = purchase(5, 100000)
    const kk = stocktake(8)
    expect(run([p1, p2, kk]).rows[2]).toMatchObject({ qtyChange: -7, valueChange: -700000, qtyAfter: 8 })
    expect(run([p1, kk]).rows[1]).toMatchObject({ qtyChange: -2, valueChange: -200000, qtyAfter: 8 })
  })

  it('kiểm kê thừa', () => {
    const out = run([purchase(10, 100000), stocktake(12)])
    expect(out.rows[1]).toMatchObject({ qtyChange: 2, valueChange: 200000 })
  })

  it('đầu kỳ đặt lại số lượng và giá trị', () => {
    const out = run([opening(5, 90000)], { qty: 3, value: 0, avg: 0 })
    expect(out.rows[0]).toMatchObject({
      qtyChange: 2,
      valueChange: 450000,
      valueAfter: 450000,
      avgAfter: 90000,
      costMissing: false,
    })
  })

  it('trả nhà cung cấp theo giá nêu', () => {
    const out = run([purchase(10, 100000), purchase(10, 120000), purchaseReturn(-5, 120000)])
    expect(out.rows[2]).toMatchObject({ valueChange: -600000, qtyAfter: 15, valueAfter: 1600000 })
    expect(out.rows[2].avgAfter).toBeCloseTo(106666.67, 2)
  })

  it('dòng cũ không giá', () => {
    const out = run([manual(3)])
    expect(out.rows[0]).toMatchObject({ valueChange: 0, costMissing: true })
  })
})

describe('replayChain: các quy tắc controller chốt', () => {
  it('tự sắp theo occurredAt rồi id trước khi tính', () => {
    const p = purchase(2, 100000)
    const s = sale(-1)
    const out = run([s, p])
    expect(out.rows.map((r) => r.id)).toEqual([p.id, s.id])
    expect(out.rows[1]).toMatchObject({ valueChange: -100000, qtyAfter: 1 })
  })

  it('không sửa orderCost đầu vào', () => {
    const input: OrderCost = new Map([[7, { qty: 2, value: 200000 }]])
    const out = run([purchase(5, 150000), restore(1, 7)], ZERO, input)
    expect(input.get(7)).toEqual({ qty: 2, value: 200000 })
    expect(out.orderCost.get(7)).toEqual({ qty: 1, value: 100000 })
    expect(out.rows[1]).toMatchObject({ unitCost: 100000, valueChange: 100000 })
  })

  it('bán cộng dồn vào orderCost của đơn', () => {
    const out = run([purchase(10, 100000), sale(-2, 7), sale(-1, 7), sale(-1, 8), sale(-1)])
    expect(out.orderCost.get(7)).toEqual({ qty: 3, value: 300000 })
    expect(out.orderCost.get(8)).toEqual({ qty: 1, value: 100000 })
    expect(out.orderCost.size).toBe(2)
  })

  it('hoàn hết số của đơn trả đúng tổng giá vốn đã lấy, kể cả phần lẻ', () => {
    // bán 3 cái lúc bình quân 100000.33: lấy 300001
    const out = run([purchase(2, 100000), purchase(1, 100001), sale(-3, 7), restore(1, 7), customerReturn(2, 7)])
    expect(out.rows[2].valueChange).toBe(-300001)
    expect(out.rows[3].valueChange).toBe(100000)
    expect(out.rows[4].valueChange).toBe(200001)
    expect(out.orderCost.get(7)).toEqual({ qty: 0, value: 0 })
    expect(out.end).toMatchObject({ qty: 3, value: 300001 })
  })

  it('khách trả của đơn không có trong orderCost: theo bình quân hiện tại', () => {
    const out = run([purchase(10, 100000), customerReturn(1, 99), restore(1, null)])
    expect(out.rows[1]).toMatchObject({ unitCost: 100000, valueChange: 100000, costMissing: false })
    expect(out.rows[2]).toMatchObject({ unitCost: 100000, valueChange: 100000 })
  })

  it('xuất hủy và kiểm kê về 0 cũng dồn phần lẻ', () => {
    const base = () => [purchase(2, 100000), purchase(1, 100001)]
    expect(run([...base(), writeOff(-3)]).rows[2]).toMatchObject({ valueChange: -300001, valueAfter: 0 })
    expect(run([...base(), stocktake(0)]).rows[2]).toMatchObject({
      qtyChange: -3,
      valueChange: -300001,
      valueAfter: 0,
    })
    expect(run([...base(), manual(-3)]).rows[2]).toMatchObject({ valueChange: -300001, valueAfter: 0 })
  })

  it('trả nhà cung cấp hết hàng: giá trị về 0, phần chênh vào cogsAdjust', () => {
    const out = run([purchase(2, 100000), purchase(1, 100001), purchaseReturn(-3, 100000)])
    expect(out.rows[2]).toMatchObject({ valueChange: -300000, cogsAdjust: -1, qtyAfter: 0, valueAfter: 0 })
  })

  it('quy tắc 4, nhập chưa lấp hết tồn âm: giá trị sau = tồn sau × giá nhập, bình quân theo giá nhập', () => {
    // 1 @ 100.000, sell 5 (−4 worth −400.000), buy 3 @ 130.000: still −1, now valued at 130.000.
    const out = run([purchase(1, 100000), sale(-5), purchase(3, 130000)])
    expect(out.rows[2]).toMatchObject({ valueChange: 390000, cogsAdjust: -120000, qtyAfter: -1, valueAfter: -130000, avgAfter: 130000 })
  })

  it('trả nhà cung cấp giá cao hơn giá trị còn lại: tồn dương không mang giá trị âm, phần dư vào cogsAdjust', () => {
    // 10 @ 100 + 1 @ 1.000 = 2.000 for 11; 9 sold at the average leave 2 worth 364; the 1.000 unit goes back.
    const out = run([purchase(10, 100), purchase(1, 1000), sale(-9), purchaseReturn(-1, 1000)])
    expect(out.rows[2]).toMatchObject({ qtyAfter: 2, valueAfter: 364 })
    expect(out.rows[3]).toMatchObject({ valueChange: -1000, cogsAdjust: 636, qtyAfter: 1, valueAfter: 0, avgAfter: 0 })
    expect(out.end).toEqual({ qty: 1, value: 0, avg: 0 })
    // Within the remaining value nothing changes.
    expect(run([purchase(10, 100), purchase(1, 150), purchaseReturn(-1, 150)]).rows[2]).toMatchObject({ cogsAdjust: 0, qtyAfter: 10, valueAfter: 1000 })
  })

  it('trả nhà cung cấp làm tồn âm: giá trị sau = tồn sau × bình quân trước dòng', () => {
    const out = run([purchase(2, 100000), purchaseReturn(-3, 120000)])
    expect(out.rows[1]).toMatchObject({
      valueChange: -360000,
      cogsAdjust: 60000,
      qtyAfter: -1,
      valueAfter: -100000,
      avgAfter: 100000,
      costMissing: false,
    })
  })

  it('nhập giá 0 là giá thật, đầu kỳ giá 0 là thiếu giá', () => {
    expect(run([purchase(2, 0)]).rows[0]).toMatchObject({ valueChange: 0, costMissing: false })
    expect(run([opening(2, 0)]).rows[0]).toMatchObject({ valueChange: 0, costMissing: true })
  })

  it('giữ giá bình quân gần nhất khi tồn về 0, bán tiếp theo giá đó', () => {
    const out = run([purchase(2, 100000), sale(-2), sale(-1)])
    expect(out.rows[1]).toMatchObject({ qtyAfter: 0, avgAfter: 100000 })
    expect(out.rows[2]).toMatchObject({ unitCost: 100000, valueChange: -100000, valueAfter: -100000 })
    expect(out.end).toEqual({ qty: -1, value: -100000, avg: 100000 })
  })

  it('đầu kỳ về 0 vẫn đặt bình quân bằng đơn giá', () => {
    const out = run([opening(0, 90000)], { qty: 2, value: 160000, avg: 80000 })
    expect(out.rows[0]).toMatchObject({ qtyChange: -2, valueChange: -160000, valueAfter: 0, avgAfter: 90000 })
  })

  it('dòng kiểm kê không chênh thì không đánh dấu thiếu giá', () => {
    const out = run([manual(2), stocktake(2)])
    expect(out.rows[1]).toMatchObject({ qtyChange: 0, valueChange: 0, costMissing: false })
  })

  it('giữ đủ số lẻ cho unitCost và avgAfter', () => {
    const out = run([purchase(2, 100000), purchase(1, 100001), sale(-1)])
    expect(out.rows[1].avgAfter).toBe(300001 / 3)
    expect(out.rows[2].unitCost).toBe(300001 / 3)
    expect(out.rows[2].avgAfter).toBe(200001 / 2)
  })
})

describe('replayChain: hoàn hàng khi tồn âm (giống quy tắc 4)', () => {
  // Đơn 7 bán 1 cái giá vốn 100000. Đơn 8 bán vượt tồn theo bình quân 150000.
  const setup = (sold8: number) => [purchase(1, 100000), sale(-1, 7), purchase(1, 150000), sale(-sold8, 8)]

  it('về đúng 0: giá trị về 0, phần chênh vào cogsAdjust', () => {
    const out = run([...setup(2), customerReturn(1, 7)])
    expect(out.rows[3]).toMatchObject({ qtyAfter: -1, valueAfter: -150000 })
    expect(out.rows[4]).toMatchObject({
      unitCost: 100000,
      valueChange: 100000,
      cogsAdjust: 50000,
      qtyAfter: 0,
      valueAfter: 0,
    })
  })

  it('vẫn âm: giá trị sau = tồn sau × bình quân trước dòng', () => {
    const out = run([...setup(3), restore(1, 7)])
    expect(out.rows[4]).toMatchObject({
      valueChange: 100000,
      cogsAdjust: 50000,
      qtyAfter: -1,
      valueAfter: -150000,
      avgAfter: 150000,
    })
  })

  it('vượt lên dương: giá trị sau = tồn sau × giá vốn của đơn', () => {
    const rows = [purchase(2, 100000), sale(-2, 7), purchase(1, 150000), sale(-2, 8), restore(2, 7)]
    const out = run(rows)
    expect(out.rows[4]).toMatchObject({
      valueChange: 200000,
      cogsAdjust: 50000,
      qtyAfter: 1,
      valueAfter: 100000,
      avgAfter: 100000,
    })
  })
})

describe('replayChain: dữ liệu hỏng thì báo lỗi, không tính bừa', () => {
  it('thiếu targetQty ở đầu kỳ hoặc kiểm kê', () => {
    expect(() => replayChain(ZERO, new Map(), [mk('stocktake')])).toThrow()
    expect(() => replayChain(ZERO, new Map(), [mk('opening', { unitCost: 1 })])).toThrow()
  })

  it('thiếu đơn giá ở dòng có đơn giá nêu', () => {
    expect(() => replayChain(ZERO, new Map(), [mk('purchase', { qtyChange: 1 })])).toThrow()
    expect(() => replayChain(ZERO, new Map(), [mk('purchase_return', { qtyChange: -1 })])).toThrow()
    expect(() => replayChain(ZERO, new Map(), [mk('opening', { targetQty: 1 })])).toThrow()
  })
})
