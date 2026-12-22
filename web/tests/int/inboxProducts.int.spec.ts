import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { searchProductsForBot } from '@/lib/inbox/bot/products'
import config from '@/payload.config'

import { newProduct } from '../helpers/inventory'

let payload: Payload
const ids: number[] = []
const run = Date.now().toString(36).replace(/[0-9]/g, 'q')
const mouse = `Chuột Logitech G102 ${run}`
const ram = `RAM Kingston 8GB ${run}`
let mouseSlug = ''

describe('searchProductsForBot', () => {
  beforeAll(async () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://shop.test'
    payload = await getPayload({ config })
    const a = await newProduct(payload, { name: mouse, price: 450000, allowPreorder: true })
    const b = await newProduct(payload, { name: ram, contactForPrice: true, price: 900000 })
    ids.push(a.id, b.id)
    mouseSlug = a.slug as string
  })
  afterAll(async () => {
    for (const id of ids) await payload.delete({ collection: 'products', id, overrideAccess: true, context: { skipRevalidate: true } })
  })

  it('tìm không dấu', async () => {
    const r = await searchProductsForBot(payload, `chuot logitech ${run}`)
    const hit = r.find((p) => p.name === mouse)
    expect(hit).toBeTruthy()
    expect(r[0].name).toBe(mouse)
    expect(hit!.priceText).toBe('450.000₫')
    expect(hit!.stock).toBe('Đặt trước')
    expect(hit!.url).toBe(`https://shop.test/san-pham/${mouseSlug}`)
  })

  it('liên hệ báo giá không lộ giá', async () => {
    const r = await searchProductsForBot(payload, `ram kingston ${run}`)
    const hit = r.find((p) => p.name === ram)
    expect(hit?.priceText).toBe('Liên hệ')
  })

  it('không trả số tồn', async () => {
    const r = await searchProductsForBot(payload, `chuot logitech ${run}`)
    expect(Object.keys(r.find((p) => p.name === mouse)!).sort()).toEqual(['name', 'priceText', 'sku', 'stock', 'url'])
  })
})
