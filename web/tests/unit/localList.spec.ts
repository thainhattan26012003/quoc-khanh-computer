import { describe, expect, it } from 'vitest'

import { pushRecent, readIds, toggleCapped } from '@/lib/domain/localList'

describe('toggleCapped', () => {
  it('refuses a new id when the list is full', () => {
    expect(toggleCapped(['a', 'b', 'c'], 'd', 3)).toEqual({ list: ['a', 'b', 'c'], refused: true })
  })
  it('removes an id that is already there', () => {
    expect(toggleCapped(['a'], 'a', 3)).toEqual({ list: [], refused: false })
  })
  it('appends while there is room', () => {
    expect(toggleCapped(['a'], 'b', 3)).toEqual({ list: ['a', 'b'], refused: false })
  })
  it('still removes from a full list', () => {
    expect(toggleCapped(['a', 'b', 'c'], 'b', 3)).toEqual({ list: ['a', 'c'], refused: false })
  })
})

describe('pushRecent', () => {
  it('moves an existing id to the front', () => {
    expect(pushRecent(['a', 'b'], 'b')).toEqual(['b', 'a'])
  })
  it('caps at 8 by default', () => {
    const list = ['1', '2', '3', '4', '5', '6', '7', '8']
    const next = pushRecent(list, '9')
    expect(next).toHaveLength(8)
    expect(next[0]).toBe('9')
    expect(next).not.toContain('8')
  })
})

describe('readIds', () => {
  it('returns [] for broken JSON, null and non-arrays', () => {
    expect(readIds('{bad')).toEqual([])
    expect(readIds(null)).toEqual([])
    expect(readIds('{"a":1}')).toEqual([])
  })
  it('keeps strings only', () => {
    expect(readIds('[1,"x"]')).toEqual(['x'])
  })
})
