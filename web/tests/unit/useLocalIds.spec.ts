// @vitest-environment jsdom
import { act, render, renderHook } from '@testing-library/react'
import { createElement } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { RecordView } from '@/components/store/RecordView'
import { useLocalIds } from '@/components/store/useLocalIds'
import { pushRecent } from '@/lib/domain/localList'

const stored = () => JSON.parse(window.localStorage.getItem('qk-recent') ?? 'null') as unknown

afterEach(() => {
  vi.restoreAllMocks()
  window.localStorage.clear()
})

describe('useLocalIds: set', () => {
  it('ghi mảng và báo cho component đang dùng', () => {
    const { result } = renderHook(() => useLocalIds('qk-recent'))
    expect(result.current[0]).toEqual([])
    act(() => result.current[1](['1', '2']))
    expect(stored()).toEqual(['1', '2'])
    expect(result.current[0]).toEqual(['1', '2'])
  })

  it('hàm cập nhật nhận danh sách đang lưu lúc gọi, không phải danh sách component đã thấy', () => {
    const { result } = renderHook(() => useLocalIds('qk-recent'))
    // Written behind the hook's back (no event): what it rendered with is now stale.
    window.localStorage.setItem('qk-recent', JSON.stringify(['7', '8']))
    expect(result.current[0]).toEqual([])
    const seen: string[][] = []
    act(() =>
      result.current[1]((current) => {
        seen.push(current)
        return pushRecent(current, '9', 8)
      }),
    )
    expect(seen).toEqual([['7', '8']])
    expect(stored()).toEqual(['9', '7', '8'])
    expect(result.current[0]).toEqual(['9', '7', '8'])
  })

  it('danh sách lưu bị hỏng thì hàm cập nhật nhận danh sách rỗng', () => {
    window.localStorage.setItem('qk-recent', '{not json')
    const { result } = renderHook(() => useLocalIds('qk-recent'))
    act(() => result.current[1]((current) => pushRecent(current, '5', 8)))
    expect(stored()).toEqual(['5'])
  })

  it('localStorage bị chặn: không ném lỗi, danh sách vẫn rỗng', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    const { result } = renderHook(() => useLocalIds('qk-recent'))
    expect(() => act(() => result.current[1]((current) => pushRecent(current, '5', 8)))).not.toThrow()
    expect(result.current[0]).toEqual([])
  })
})

describe('RecordView', () => {
  it('khi hydrate trang sản phẩm, đưa sản phẩm lên đầu mà giữ các sản phẩm đã xem trước đó', async () => {
    window.localStorage.setItem('qk-recent', JSON.stringify(['1', '2', '3']))
    // The server rendered the product page without any stored list; hydration first renders with that empty snapshot.
    const container = document.createElement('div')
    container.innerHTML = renderToString(createElement(RecordView, { id: '2' }))
    document.body.append(container)
    await act(async () => {
      hydrateRoot(container, createElement(RecordView, { id: '2' }))
    })
    expect(stored()).toEqual(['2', '1', '3'])
  })

  it('giữ tối đa 8 sản phẩm', () => {
    window.localStorage.setItem('qk-recent', JSON.stringify(['1', '2', '3', '4', '5', '6', '7', '8']))
    render(createElement(RecordView, { id: '9' }))
    expect(stored()).toEqual(['9', '1', '2', '3', '4', '5', '6', '7'])
  })
})
