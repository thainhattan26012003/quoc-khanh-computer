import { describe, expect, it } from 'vitest'

import {
  INDEX_MAX_AGE_MS,
  indexAction,
  productIndex,
  searchLocal,
  stockLevel,
} from '@/components/staff/shell/commandPalette/localSearch'
import { commandsFor } from '@/components/staff/shell/commands'
import type { ProductIndexItem } from '@/lib/staff/productIndex'

const p = (id: number, sku: string, name: string, stockQty = 5): ProductIndexItem => ({
  id,
  sku,
  name,
  stockQty,
  avgCost: 0,
  vatRate: null,
  lastCost: null,
  price: null,
})

const ITEMS = [
  p(1, 'G304-BK', 'Chuột Logitech G304 Lightspeed không dây, đen', 14),
  p(2, 'G304-WH', 'Chuột Logitech G304 Lightspeed không dây, trắng', 2),
  p(3, 'AKKO-3087', 'Bàn phím cơ AKKO 3087 DS Horizon', 0),
  p(4, 'SS-980-1T', 'SSD Samsung 980 1TB NVMe', 9),
]

describe('searchLocal', () => {
  const idx = productIndex(ITEMS)

  it('gõ SKU: nhóm sản phẩm đứng trước, mã khớp sát nhất đầu tiên', () => {
    const groups = searchLocal('G304-BK', idx)
    expect(groups[0].key).toBe('products')
    expect(groups[0].hits[0].item).toMatchObject({ id: 1 })
  })

  it('gõ tên việc (có hoặc không dấu): nhóm lệnh đứng trước, lệnh đúng đầu tiên', () => {
    for (const q of ['nhập mua', 'nhap mua']) {
      const groups = searchLocal(q, idx)
      expect(groups[0].key).toBe('commands')
      expect(groups[0].hits[0].item).toMatchObject({ id: 'do:new-purchase' })
    }
    expect(searchLocal('kiem ke', idx)[0].hits[0].item).toMatchObject({ id: 'do:new-stocktake' })
  })

  it('tên sản phẩm không dấu, mọi từ phải khớp; tối đa 6 sản phẩm, 5 lệnh', () => {
    const groups = searchLocal('chuot trang', idx)
    const prod = groups.find((g) => g.key === 'products')
    expect(prod?.hits.map((h) => h.item)).toEqual([expect.objectContaining({ id: 2 })])
    const many = productIndex(Array.from({ length: 20 }, (_, i) => p(i + 10, `CAM-${i}`, 'Webcam')))
    const g = searchLocal('webcam', many).find((x) => x.key === 'products')
    expect(g?.hits).toHaveLength(6)
    for (const x of searchLocal('a', many)) expect(x.hits.length).toBeLessThanOrEqual(6)
  })

  it('chưa có danh mục: chỉ tìm lệnh; không khớp gì: rỗng; chuỗi trống: rỗng', () => {
    expect(searchLocal('G304', null).every((g) => g.key === 'commands')).toBe(true)
    expect(searchLocal('zzqqxxkhongco', idx)).toEqual([])
    expect(searchLocal('   ', idx)).toEqual([])
  })
})

describe('stockLevel', () => {
  it('chữ luôn nói trạng thái, không chỉ màu', () => {
    expect(stockLevel(14)).toEqual({ tone: 'ok', text: 'Tồn 14' })
    expect(stockLevel(3)).toEqual({ tone: 'warn', text: 'Sắp hết · tồn 3' })
    expect(stockLevel(1)).toEqual({ tone: 'warn', text: 'Sắp hết · tồn 1' })
    expect(stockLevel(0)).toEqual({ tone: 'danger', text: 'Hết hàng' })
    expect(stockLevel(-2)).toEqual({ tone: 'danger', text: 'Tồn âm −2' })
  })
})

describe('indexAction (danh mục sản phẩm: stale-while-revalidate)', () => {
  const now = 1_000_000
  it('chưa có hoặc lần trước lỗi: nạp', () => {
    expect(indexAction({ status: 'idle', loadedAt: null }, false, now)).toBe('load')
    expect(indexAction({ status: 'error', loadedAt: null }, false, now)).toBe('load')
  })
  it('còn mới: thôi; cũ quá 60 giây: nạp lại ở nền', () => {
    expect(indexAction({ status: 'ready', loadedAt: now - 1000 }, false, now)).toBe('none')
    expect(indexAction({ status: 'ready', loadedAt: now - INDEX_MAX_AGE_MS }, false, now)).toBe(
      'none',
    )
    expect(indexAction({ status: 'ready', loadedAt: now - INDEX_MAX_AGE_MS - 1 }, false, now)).toBe(
      'refresh',
    )
  })
  it('đang nạp: không gọi chồng', () => {
    expect(indexAction({ status: 'loading', loadedAt: null }, true, now)).toBe('none')
    expect(indexAction({ status: 'ready', loadedAt: 0 }, true, now)).toBe('none')
  })
})

describe('commandsFor: lọc lệnh theo quyền như menu trái', () => {
  it('không được đọc users, audit-logs, site-settings: ẩn Người dùng, Nhật ký sửa đổi, Cài đặt cửa hàng', () => {
    const perms = {
      collections: { orders: { read: true }, products: { read: true }, users: { read: false } },
      globals: {},
    }
    const ids = commandsFor(perms).map((c) => c.id)
    expect(ids).toContain('go:orders')
    expect(ids).toContain('go:products')
    expect(ids).toContain('go:stock') // màn hình riêng của quản trị, không theo collection
    expect(ids).not.toContain('go:users')
    expect(ids).not.toContain('go:audit-logs')
    expect(ids).not.toContain('go:settings')
    expect(ids).not.toContain('go:posts')
  })

  it('lệnh bị ẩn không ra khi gõ tìm', () => {
    const allowed = commandsFor({ collections: {}, globals: {} })
    const hits = searchLocal('nguoi dung', null, allowed).flatMap((g) => g.hits.map((h) => (h.item as { id: string }).id))
    expect(hits).not.toContain('go:users')
    expect(searchLocal('nguoi dung', null).flatMap((g) => g.hits.map((h) => (h.item as { id: string }).id))).toContain('go:users')
  })

  it('chưa có quyền (chưa nạp): chỉ còn lệnh tới màn hình riêng', () => {
    expect(commandsFor(undefined).every((c) => !/\/admin\/(collections|globals)\//.test(c.href))).toBe(true)
  })
})
