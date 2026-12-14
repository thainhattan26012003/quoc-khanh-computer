// Integration tests must never touch the dev DB: map DATABASE_URL_TEST onto DATABASE_URL.
import { config } from 'dotenv'

config({ path: '.env.local' })
config({ path: '.env' })

const testUrl = process.env.DATABASE_URL_TEST
if (!testUrl) {
  throw new Error('DATABASE_URL_TEST is required to run integration tests')
}
process.env.DATABASE_URL = testUrl
