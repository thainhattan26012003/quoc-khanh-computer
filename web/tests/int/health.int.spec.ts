import { getPayload, type Payload } from 'payload'
import { beforeAll, describe, expect, it } from 'vitest'

import config from '@/payload.config'

let payload: Payload

describe('health', () => {
  beforeAll(async () => {
    payload = await getPayload({ config })
  })

  it('boots payload against the test database', async () => {
    expect(payload).toBeDefined()
    expect(process.env.DATABASE_URL).toBe(process.env.DATABASE_URL_TEST)
  })

  it('finds users', async () => {
    const result = await payload.find({ collection: 'users' })
    expect(result).toHaveProperty('docs')
    expect(Array.isArray(result.docs)).toBe(true)
  })
})
