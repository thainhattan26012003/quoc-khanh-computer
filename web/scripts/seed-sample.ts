// Run: pnpm seed:sample  (payload run loads .env and the Payload config)
import { getPayload } from 'payload'

import config from '../src/payload.config'
import { runSeed } from '../src/lib/sample/seed'

const payload = await getPayload({ config })
await runSeed(payload)
