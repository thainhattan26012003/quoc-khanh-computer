import type { CollectionConfig, Field, GlobalConfig } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import { ORDER_STATUS_LABEL, ORDER_STATUS_OPTIONS } from '@/lib/domain/orderStatus'
import { safeDecode } from '@/lib/domain/text'

const revalidateTag = vi.fn()
vi.mock('next/cache', () => ({ revalidateTag: (...a: unknown[]) => revalidateTag(...a) }))

describe('order status labels', () => {
  it('has one map used by the admin select options', () => {
    expect(ORDER_STATUS_LABEL).toEqual({ new: 'Mới', confirmed: 'Đã chốt', shipping: 'Đang giao', completed: 'Hoàn thành', cancelled: 'Đã hủy' })
    expect(ORDER_STATUS_OPTIONS.map((o) => [o.value, o.label])).toEqual(Object.entries(ORDER_STATUS_LABEL))
  })
})

describe('safeDecode', () => {
  it('decodes, and returns null on malformed input', () => {
    expect(safeDecode('chu%E1%BB%99t')).toBe('chuột')
    expect(safeDecode('%E0%A4%A')).toBeNull()
    expect(safeDecode('%')).toBeNull()
  })
})

describe('brand revalidation', () => {
  it('expires the products tag after a change or delete, unless skipRevalidate', async () => {
    const { revalidateBrandAfterChange, revalidateBrandAfterDelete } = await import('@/hooks/revalidateBrand')
    revalidateTag.mockClear()
    await revalidateBrandAfterChange({ doc: {}, req: { context: {} } } as never)
    await revalidateBrandAfterDelete({ doc: {}, req: { context: {} } } as never)
    expect(revalidateTag).toHaveBeenCalledTimes(2)
    expect(revalidateTag).toHaveBeenCalledWith('products', { expire: 0 })
    revalidateTag.mockClear()
    await revalidateBrandAfterChange({ doc: {}, req: { context: { skipRevalidate: true } } } as never)
    expect(revalidateTag).not.toHaveBeenCalled()
  })
})

// Mọi trường người dùng thấy trong quản trị có nhãn tiếng Việt (không để Payload tự ghép nhãn từ `name` tiếng Anh).
// Đọc cấu hình thô của từng collection/global: cấu hình đã sanitize tự điền nhãn nên không kiểm được.
describe('nhãn trường trong quản trị', () => {
  const modules = {
    ...import.meta.glob<Record<string, unknown>>('../../src/collections/*.ts', { eager: true }),
    ...import.meta.glob<Record<string, unknown>>('../../src/globals/*.ts', { eager: true }),
  }
  const configs = Object.values(modules)
    .flatMap((m) => Object.values(m))
    .filter((v): v is CollectionConfig | GlobalConfig => typeof v === 'object' && v !== null && 'slug' in v && 'fields' in v)

  const unlabelled = (fields: Field[], path: string): string[] =>
    fields.flatMap((f): string[] => {
      if (f.type === 'ui') return []
      if ('hidden' in f && f.hidden) return []
      if (f.admin && 'hidden' in f.admin && f.admin.hidden) return []
      if (f.type === 'tabs') return f.tabs.flatMap((t) => unlabelled(t.fields, `${path}.${'name' in t && t.name ? t.name : String(t.label)}`))
      // row và collapsible không có ô nhập riêng: chỉ kiểm trường con.
      if (f.type === 'row' || f.type === 'collapsible') return unlabelled(f.fields, path)
      // Nhóm không tên (UnnamedGroupField) chỉ là khung: đặt tên theo đường dẫn cha.
      const here = 'name' in f ? `${path}.${f.name}` : path
      const own = 'label' in f && f.label ? [] : [here]
      const children = 'fields' in f && Array.isArray(f.fields) ? unlabelled(f.fields, here) : []
      return [...own, ...children]
    })

  it('đọc được mọi collection và global', () => {
    expect(configs.map((c) => c.slug)).toEqual(expect.arrayContaining(['products', 'orders', 'users', 'site-settings', 'inventory-vouchers']))
  })

  it('mọi trường có label (trừ trường ui và trường ẩn)', () => {
    expect(configs.flatMap((c) => unlabelled(c.fields, c.slug))).toEqual([])
  })

  it('mọi collection có labels và global có label', () => {
    const missing = configs.filter((c) => ('labels' in c ? !c.labels?.singular || !c.labels?.plural : !('label' in c && c.label)))
    expect(missing.map((c) => c.slug)).toEqual([])
  })
})
