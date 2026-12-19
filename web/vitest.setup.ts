import { config } from 'dotenv'
import { vi } from 'vitest'

// Integration tests must never touch the dev DB: map DATABASE_URL_TEST onto DATABASE_URL.
config({ path: '.env.local' })
config({ path: '.env' })

const testUrl = process.env.DATABASE_URL_TEST
if (!testUrl) {
  throw new Error('DATABASE_URL_TEST is required to run integration tests')
}
process.env.DATABASE_URL = testUrl
// Integration tests create and delete uploads: keep them on local disk, never in an S3 bucket set in .env.local.
for (const k of Object.keys(process.env)) if (k.startsWith('S3_')) process.env[k] = ''

// Endpoints called directly have no Next request scope, where the real `after` throws: run the task straight away.
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: (task: () => unknown) => {
    void Promise.resolve().then(task)
  },
}))
