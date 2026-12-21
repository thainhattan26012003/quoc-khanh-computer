import Fuse from 'fuse.js'

import { qty } from '@/components/staff/ui/fmt'
import type { Tone } from '@/components/staff/ui/StatusBadge'
import { stripVietnamese } from '@/lib/domain/text'
import type { ProductIndexItem } from '@/lib/staff/productIndex'

import { commands, type Command } from '../commands'

// Phần tìm tại trình duyệt của bảng lệnh (lệnh và sản phẩm), hàm thuần: không React, không gọi mạng.

export const MAX_PRODUCTS = 6
export const MAX_COMMANDS = 5
/** Ngưỡng sắp hết mặc định (chủ chốt 3 chiếc); danh mục gõ tìm không mang ngưỡng riêng từng mã. */
export const LOW_STOCK = 3
/** Danh mục sản phẩm cũ hơn mốc này thì lần mở bảng sau nạp lại ở nền (vẫn hiện bản đang có ngay). */
export const INDEX_MAX_AGE_MS = 60_000

type Doc<T> = { item: T; k0: string; k1: string }
export type LocalIndex<T> = Fuse<Doc<T>>
export type Hit<T> = { item: T; score: number }

function makeIndex<T>(items: T[], fields: (t: T) => [string, string]): LocalIndex<T> {
  const docs = items.map((item) => {
    const [a, b] = fields(item)
    return { item, k0: stripVietnamese(a), k1: stripVietnamese(b) }
  })
  return new Fuse(docs, {
    threshold: 0.3,
    ignoreLocation: true,
    includeScore: true,
    keys: [
      { name: 'k0', weight: 2 },
      { name: 'k1', weight: 1 },
    ],
  })
}

/** Mỗi từ gõ (đã bỏ dấu) phải khớp gần đúng ở một trong hai trường, như ô Combobox. Điểm nhỏ là khớp sát. */
function find<T>(index: LocalIndex<T>, q: string, limit: number): Hit<T>[] {
  const tokens = stripVietnamese(q).split(' ').filter(Boolean)
  if (!tokens.length) return []
  const query = { $and: tokens.map((t) => ({ $or: ['k0', 'k1'].map((k) => ({ [k]: t })) })) }
  return index.search(query, { limit }).map((r) => ({ item: r.item.item, score: r.score ?? 1 }))
}

/** Chỉ mục sản phẩm theo SKU (nặng ký hơn) và tên. */
export const productIndex = (items: ProductIndexItem[]) => makeIndex(items, (p) => [p.sku, p.name])

// Chỉ mục lệnh theo danh sách (danh sách đã lọc quyền giữ nguyên tham chiếu giữa các lần gõ).
const commandIdx = new WeakMap<readonly Command[], LocalIndex<Command>>()
function commandIndex(list: readonly Command[]): LocalIndex<Command> {
  let idx = commandIdx.get(list)
  if (!idx) commandIdx.set(list, (idx = makeIndex([...list], (c) => [c.label, c.keywords])))
  return idx
}

export type LocalGroup =
  { key: 'products'; hits: Hit<ProductIndexItem>[] } | { key: 'commands'; hits: Hit<Command>[] }

/**
 * Sản phẩm (tối đa 6) và lệnh (tối đa 5, trong `commandList`) khớp `term`; nhóm khớp sát hơn đứng trước (gõ SKU thì sản phẩm trước, gõ tên
 * việc thì lệnh trước); nhóm rỗng bị bỏ. `products` null khi danh mục chưa nạp xong.
 */
export function searchLocal(
  term: string,
  products: LocalIndex<ProductIndexItem> | null,
  /** Lệnh được thấy (đã lọc quyền, `commandsFor`); mặc định mọi lệnh. */
  commandList: readonly Command[] = commands,
): LocalGroup[] {
  const groups: (LocalGroup & { best: number })[] = []
  const prod = products ? find(products, term, MAX_PRODUCTS) : []
  const cmd = find(commandIndex(commandList), term, MAX_COMMANDS)
  if (prod.length) groups.push({ key: 'products', hits: prod, best: prod[0].score })
  if (cmd.length) groups.push({ key: 'commands', hits: cmd, best: cmd[0].score })
  return groups.sort((a, b) => a.best - b.best).map(({ best: _best, ...g }) => g as LocalGroup)
}

/** Nhãn tồn của một mã: chữ luôn nói trạng thái (màu không là tín hiệu duy nhất). */
export function stockLevel(n: number): { tone: Tone; text: string } {
  if (n < 0) return { tone: 'danger', text: `Tồn âm ${qty(n)}` }
  if (n === 0) return { tone: 'danger', text: 'Hết hàng' }
  if (n <= LOW_STOCK) return { tone: 'warn', text: `Sắp hết · tồn ${qty(n)}` }
  return { tone: 'ok', text: `Tồn ${qty(n)}` }
}

export type IndexState = {
  status: 'idle' | 'loading' | 'error' | 'ready'
  items: ProductIndexItem[]
  /** Lúc nạp xong lần gần nhất (ms), null khi chưa có. */
  loadedAt: number | null
}

/**
 * Khi mở bảng: chưa có danh mục (hoặc lần trước lỗi) thì nạp; có rồi mà cũ quá 60 giây thì nạp lại ở nền, vẫn dùng
 * bản đang có (stale-while-revalidate); đang nạp hoặc còn mới thì thôi.
 */
export function indexAction(
  s: Pick<IndexState, 'status' | 'loadedAt'>,
  inFlight: boolean,
  now: number,
): 'load' | 'refresh' | 'none' {
  if (inFlight) return 'none'
  if (s.status !== 'ready' || s.loadedAt == null) return 'load'
  return now - s.loadedAt > INDEX_MAX_AGE_MS ? 'refresh' : 'none'
}
