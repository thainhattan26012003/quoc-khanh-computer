// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DealGrid } from '@/components/home/DealGrid'
import type { CardProduct } from '@/lib/domain/types'

// The real card needs the cart and the router; here it only has to show its own sale end line, like the big card does.
vi.mock('@/components/store/ProductCard', async () => {
  const { SaleEndsNote } = await import('@/components/store/SaleEndsNote')
  return {
    ProductCard: ({ p, variant = 'grid' }: { p: CardProduct; variant?: 'grid' | 'big' }) =>
      createElement('article', { 'data-variant': variant }, variant === 'big' ? createElement(SaleEndsNote, { iso: p.saleEndsAt }) : null),
  }
})

afterEach(cleanup)

const deal = (id: string, saleEndsAt: string | null): CardProduct => ({
  id,
  slug: id,
  name: id,
  brand: '',
  image: null,
  images: [],
  warrantyMonths: null,
  peek: [],
  saleEndsAt,
  shortSpecs: '',
  price: 900,
  compareAtPrice: 1000,
  badges: [],
  stockStatus: 'in_stock',
  attrs: {},
  createdAt: '2026-01-01T00:00:00.000Z',
})

// Far ahead, so the label is shown whatever today is.
const END = '2099-12-21T05:00:00.000Z'
const headNote = (c: HTMLElement) => c.querySelector('#home-deals > div [data-sale-ends]')
const bigNote = (c: HTMLElement) => c.querySelector('[data-variant="big"] [data-sale-ends]')

describe('DealGrid: "Giá giảm đến hết" under the heading', () => {
  it('every deal ends on the same day: the head says so, and the big card too', () => {
    const { container } = render(createElement(DealGrid, { deals: ['a', 'b', 'c', 'd', 'e'].map((id) => deal(id, END)) }))
    expect(headNote(container)?.textContent).toBe('Giá giảm đến hết 21/12')
    expect(bigNote(container)?.textContent).toBe('Giá giảm đến hết 21/12')
  })

  it('only the biggest deal has a date: no head note (it would read as the end of every deal), the big card keeps its own', () => {
    const deals = [deal('a', END), ...['b', 'c', 'd', 'e'].map((id) => deal(id, null))]
    const { container } = render(createElement(DealGrid, { deals }))
    expect(headNote(container)).toBeNull()
    expect(bigNote(container)?.textContent).toBe('Giá giảm đến hết 21/12')
  })

  it('dates differ: no head note', () => {
    const deals = [deal('a', END), deal('b', '2099-12-28T05:00:00.000Z')]
    const { container } = render(createElement(DealGrid, { deals }))
    expect(headNote(container)).toBeNull()
    expect(bigNote(container)).not.toBeNull()
  })
})
