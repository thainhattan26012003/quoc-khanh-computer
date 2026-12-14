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
