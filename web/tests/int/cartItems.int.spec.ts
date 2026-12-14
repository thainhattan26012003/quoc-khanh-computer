import { getPayload, type Payload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { getCartItemsFresh } from '@/lib/data/cartItems'
import config from '@/payload.config'

let payload: Payload
let id: number
const run = Date.now().toString(36)

describe('fresh cart items (uncached read behind /cart-items.json?fresh=1)', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
    const p = await payload.create({
      collection: 'products',
      data: { name: `Fresh ${run}`, sku: `FR-${run}`, price: 100000, status: 'published' } as never,
      overrideAccess: true,
      context: { skipRevalidate: true },
    })
    id = p.id as number
  })
  afterAll(async () => {
    await payload.delete({ collection: 'products', id, overrideAccess: true, context: { skipRevalidate: true } })
  })

  it('returns the price just written, with no Next cache involved', async () => {
    expect((await getCartItemsFresh([String(id)]))[0]?.price).toBe(100000)
    await payload.update({ collection: 'products', id, data: { price: 120000 }, overrideAccess: true, context: { skipRevalidate: true } })
    const items = await getCartItemsFresh([String(id)])
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ id: String(id), price: 120000, stockStatus: 'out_of_stock' })
  })

  it('drops drafts and junk ids', async () => {
    await payload.update({ collection: 'products', id, data: { status: 'draft' }, overrideAccess: true, context: { skipRevalidate: true } })
    expect(await getCartItemsFresh([String(id), 'abc', ''])).toEqual([])
  })
})
