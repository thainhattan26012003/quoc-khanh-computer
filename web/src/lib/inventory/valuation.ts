/**
 * Giá vốn bình quân gia quyền liên hoàn cho một sản phẩm.
 * Theo docs/superpowers/specs/2026-12-19-kho-ke-toan-design.md, mục "Loại phiếu" và "Quy tắc tính giá trị".
 * Hàm thuần: không đọc DB, không sửa đầu vào. Tiền là số nguyên đồng; unitCost, avgAfter giữ đủ số lẻ
 * (làm tròn 2 số lẻ là việc của chỗ ghi DB).
 */

export type MovementKind =
  | 'opening'
  | 'purchase'
  | 'purchase_return'
  | 'customer_return'
  | 'write_off'
  | 'stocktake'
  | 'sale'
  | 'cancel_restore'
  | 'manual_adjust'

/**
 * Một dòng sổ kho chưa tính giá. `qtyChange` bị bỏ qua với `opening`, `stocktake` (tính từ `targetQty`);
 * `unitCost` chỉ đọc với `opening`, `purchase`, `purchase_return`.
 */
export type ChainRow = {
  id: number
  kind: MovementKind
  occurredAt: string
  qtyChange: number
  targetQty: number | null
  unitCost: number | null
  orderId: number | null
}

/** Số dư. `avg` là giá bình quân gần nhất, giữ nguyên khi tồn ≤ 0. */
export type Balance = { qty: number; value: number; avg: number }

/**
 * Mỗi đơn: số đã bán ròng và giá vốn của số đó, cho sản phẩm này.
 * Bằng −Σ qtyChange và −Σ valueChange của các dòng sale, cancel_restore, customer_return mang orderId đó.
 */
export type OrderCost = Map<number, { qty: number; value: number }>

export type Costed = {
  id: number
  qtyChange: number
  /** Đơn giá thật sự đã dùng cho dòng này. */
  unitCost: number
  valueChange: number
  /** Chỉnh giá vốn hàng bán đi kèm dòng (âm là giá vốn tăng thêm). */
  cogsAdjust: number
  qtyAfter: number
  valueAfter: number
  avgAfter: number
  costMissing: boolean
}

/** Làm tròn tới đồng, nửa ra xa số 0. `+ 0` đổi -0 thành 0. */
export function roundVnd(x: number): number {
  return Math.sign(x) * Math.round(Math.abs(x)) + 0
}

function timeOf(row: ChainRow): number {
  const t = Date.parse(row.occurredAt)
  if (Number.isNaN(t)) {
    throw new Error(`Dòng sổ kho ${row.id}: occurredAt không đọc được (${row.occurredAt})`)
  }
  return t
}

/** Theo `occurredAt` (thời điểm thật, không theo chuỗi) rồi `id`. Không sửa mảng đầu vào. */
export function sortChain(rows: ChainRow[]): ChainRow[] {
  return rows
    .map((row) => ({ row, t: timeOf(row) }))
    .sort((a, b) => a.t - b.t || a.row.id - b.row.id)
    .map((k) => k.row)
}

function need(x: number | null, row: ChainRow, field: 'targetQty' | 'unitCost'): number {
  if (x === null) throw new Error(`Dòng sổ kho ${row.id} (${row.kind}) thiếu ${field}`)
  return x
}

type Step = {
  qtyChange: number
  unitCost: number
  valueChange: number
  /** Giá trị tồn sau dòng; phần chênh với giá trị trước + valueChange thành cogsAdjust. */
  valueAfter: number
  /** Đơn giá đặt làm bình quân khi tồn sau ≤ 0 (purchase, opening); null thì giữ bình quân cũ. */
  avgIfEmpty: number | null
  costMissing: boolean
}

function costRow(row: ChainRow, b: Balance, orders: OrderCost): Step {
  const avgNow = b.qty > 0 ? b.value / b.qty : b.avg
  // q × bình quân; nhân trước chia sau để đỡ sai số dấu phẩy động.
  const atAvg = (q: number) => roundVnd(b.qty > 0 ? (q * b.value) / b.qty : q * b.avg)

  switch (row.kind) {
    case 'opening': {
      // Đặt bằng: số lượng và giá trị theo phiếu, chênh lệch nằm hết trong valueChange.
      const target = need(row.targetQty, row, 'targetQty')
      const c = need(row.unitCost, row, 'unitCost')
      const valueAfter = roundVnd(target * c)
      return {
        qtyChange: target - b.qty,
        unitCost: c,
        valueChange: valueAfter - b.value,
        valueAfter,
        avgIfEmpty: c,
        costMissing: c === 0,
      }
    }

    case 'purchase': {
      const c = need(row.unitCost, row, 'unitCost')
      const q = row.qtyChange
      const valueChange = roundVnd(q * c)
      // Quy tắc 4: nhập gặp tồn ≤ 0 thì giá trị sau = tồn sau × đơn giá nhập.
      const valueAfter = b.qty <= 0 ? roundVnd((b.qty + q) * c) : b.value + valueChange
      return { qtyChange: q, unitCost: c, valueChange, valueAfter, avgIfEmpty: c, costMissing: false }
    }

    case 'purchase_return': {
      // Theo đơn giá nêu trên phiếu. Hết hàng thì giá trị về 0; âm thì theo bình quân trước dòng. Trả giá cao hơn
      // giá trị còn lại (hàng đắt đã bán một phần qua bình quân) không để tồn dương mang giá trị âm: giá trị về 0,
      // phần dư vào cogsAdjust.
      const c = need(row.unitCost, row, 'unitCost')
      const q = row.qtyChange
      const qtyAfter = b.qty + q
      const valueChange = roundVnd(q * c)
      const valueAfter = qtyAfter > 0 ? Math.max(b.value + valueChange, 0) : roundVnd(qtyAfter * avgNow)
      return { qtyChange: q, unitCost: c, valueChange, valueAfter, avgIfEmpty: null, costMissing: false }
    }

    case 'cancel_restore':
    case 'customer_return': {
      // Quy tắc 3: hoàn đúng giá vốn lúc bán của đơn; đơn chưa có giá vốn thì theo bình quân hiện tại.
      const q = row.qtyChange
      const qtyAfter = b.qty + q
      const sold = row.orderId === null ? undefined : orders.get(row.orderId)
      const fromOrder = sold !== undefined && sold.qty > 0
      const unitCost = fromOrder ? sold.value / sold.qty : avgNow
      const atUnit = (n: number) => (fromOrder ? roundVnd((n * sold.value) / sold.qty) : atAvg(n))
      const valueChange = atUnit(q)
      // Như quy tắc 4: hoàn vào khi tồn ≤ 0 thì phần lấp chỗ âm chỉnh giá vốn, không để lệch trong tồn.
      let valueAfter = b.value + valueChange
      if (b.qty <= 0) valueAfter = qtyAfter > 0 ? atUnit(qtyAfter) : roundVnd(qtyAfter * avgNow)
      addToOrder(orders, row.orderId, q, valueChange)
      return {
        qtyChange: q,
        unitCost,
        valueChange,
        valueAfter,
        avgIfEmpty: null,
        costMissing: q !== 0 && unitCost === 0,
      }
    }

    case 'sale':
    case 'write_off':
    case 'stocktake':
    case 'manual_adjust': {
      // Quy tắc 2: theo bình quân; về đúng 0 thì giá trị về 0, phần lẻ dồn vào dòng này.
      const q = row.kind === 'stocktake' ? need(row.targetQty, row, 'targetQty') - b.qty : row.qtyChange
      const qtyAfter = b.qty + q
      const valueChange = qtyAfter === 0 ? 0 - b.value : atAvg(q)
      if (row.kind === 'sale') addToOrder(orders, row.orderId, q, valueChange)
      return {
        qtyChange: q,
        unitCost: avgNow,
        valueChange,
        valueAfter: b.value + valueChange,
        avgIfEmpty: null,
        costMissing: q !== 0 && avgNow === 0,
      }
    }

    default: {
      const kind: never = row.kind
      throw new Error(`Dòng sổ kho ${row.id}: loại không biết (${String(kind)})`)
    }
  }
}

/** Đơn bán ra (q âm) cộng vào số đã bán; hoàn về (q dương) trừ đi. */
function addToOrder(orders: OrderCost, orderId: number | null, q: number, valueChange: number) {
  if (orderId === null) return
  const cur = orders.get(orderId) ?? { qty: 0, value: 0 }
  orders.set(orderId, { qty: cur.qty - q, value: cur.value - valueChange })
}

/**
 * Đi qua các dòng sổ của một sản phẩm theo thời gian (tự sắp bằng sortChain), tính giá trị từng dòng
 * và số dư sau dòng. `orderCost` đầu vào không bị sửa: trả về bản chép đã cập nhật.
 */
export function replayChain(
  start: Balance,
  orderCost: OrderCost,
  rows: ChainRow[],
): { rows: Costed[]; end: Balance; orderCost: OrderCost } {
  const orders: OrderCost = new Map(Array.from(orderCost, ([id, c]) => [id, { ...c }]))
  let b: Balance = { ...start }
  const out: Costed[] = []

  for (const row of sortChain(rows)) {
    const s = costRow(row, b, orders)
    const qtyAfter = b.qty + s.qtyChange
    const valueAfter = s.valueAfter + 0
    const avgAfter = qtyAfter > 0 ? valueAfter / qtyAfter : (s.avgIfEmpty ?? b.avg)
    out.push({
      id: row.id,
      qtyChange: s.qtyChange + 0,
      unitCost: s.unitCost + 0,
      valueChange: s.valueChange + 0,
      cogsAdjust: valueAfter - b.value - s.valueChange,
      qtyAfter,
      valueAfter,
      avgAfter: avgAfter + 0,
      costMissing: s.costMissing,
    })
    b = { qty: qtyAfter, value: valueAfter, avg: avgAfter + 0 }
  }

  return { rows: out, end: b, orderCost: orders }
}
