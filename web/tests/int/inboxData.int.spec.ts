import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'

let payload: Payload
const run = crypto.randomUUID()

describe('dữ liệu hộp thư', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
  })

  const newConv = (key: string) =>
    payload.create({
      collection: 'conversations',
      overrideAccess: true,
      data: { key, channel: 'web', externalId: key },
    })

  it('key hội thoại là duy nhất', async () => {
    const key = `web:${run}`
    await newConv(key)
    await expect(newConv(key)).rejects.toThrow()
  })

  it('externalId tin là duy nhất nhưng được để trống', async () => {
    const conv = await newConv(`web:${run}-m`)
    const msg = (externalId?: string) =>
      payload.create({
        collection: 'inbox-messages',
        overrideAccess: true,
        data: { conversation: conv.id, sender: 'customer', text: 'a', sentAt: new Date().toISOString(), externalId },
      })
    const ext = `ext-${run}`
    await msg(ext)
    await expect(msg(ext)).rejects.toThrow()
    await msg()
    await msg()
  })

  it('nhân viên không ghi trực tiếp được', async () => {
    const u = await payload.create({
      collection: 'users',
      data: { email: `inbox-${run}@test.local`, password: 'Passw0rd!x', name: 'Inbox' },
    })
    await expect(
      payload.create({
        collection: 'conversations',
        overrideAccess: false,
        user: { ...u, collection: 'users' },
        data: { key: `web:${run}-x`, channel: 'web', externalId: 'x' },
      }),
    ).rejects.toThrow(/không có quyền|Forbidden/i)
  })
})
