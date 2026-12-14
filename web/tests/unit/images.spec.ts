import sharp from 'sharp'
import { describe, expect, it } from 'vitest'

import { fetchProductImage, normalizeImage } from '@/lib/sample/images'

describe('normalizeImage', () => {
  it('turns any image into a 1000×1000 WebP on white', async () => {
    const png = await sharp({ create: { width: 300, height: 120, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .png()
      .toBuffer()
    const out = await normalizeImage(png)
    const meta = await sharp(out).metadata()
    expect(meta.format).toBe('webp')
    expect(meta.width).toBe(1000)
    expect(meta.height).toBe(1000)
    const { data } = await sharp(out).raw().toBuffer({ resolveWithObject: true })
    expect([data[0], data[1], data[2]]).toEqual([255, 255, 255])
  })

  it('rejects data that is not an image', async () => {
    await expect(normalizeImage(Buffer.from('<html>not an image</html>'))).rejects.toThrow()
  })
})

describe('fetchProductImage', () => {
  it('refuses non-https URLs before fetching', async () => {
    await expect(fetchProductImage('http://example.com/a.png', 'x')).rejects.toThrow('chỉ nhận https')
  })
})
