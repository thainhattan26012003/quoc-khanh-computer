import { describe, expect, it } from 'vitest'

import { groupImageFiles, parseImageFileName } from '@/lib/images/folderImport'

describe('parseImageFileName', () => {
  it('reads the SKU and image order from the file name', () => {
    expect(parseImageFileName('LGM-012.jpg')).toEqual({ sku: 'LGM-012', order: 1 })
    expect(parseImageFileName('LGM-012_2.PNG')).toEqual({ sku: 'LGM-012', order: 2 })
    expect(parseImageFileName('MSE-003.webp')).toEqual({ sku: 'MSE-003', order: 1 })
  })

  it('ignores files that are not images', () => {
    expect(parseImageFileName('README.md')).toBeNull()
    expect(parseImageFileName('LGM-012.html')).toBeNull()
    expect(parseImageFileName('.jpg')).toBeNull()
  })
})

describe('groupImageFiles', () => {
  it('groups by SKU case-insensitively and sorts by order', () => {
    const g = groupImageFiles(['lgm-012_2.jpg', 'LGM-012.jpg', 'MSE-003.png', 'notes.txt'])
    expect([...g.keys()].sort()).toEqual(['LGM-012', 'MSE-003'])
    expect(g.get('LGM-012')?.map((f) => f.file)).toEqual(['LGM-012.jpg', 'lgm-012_2.jpg'])
  })
})
