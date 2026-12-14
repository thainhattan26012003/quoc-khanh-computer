// Run: pnpm purge:sample
import { getPayload } from 'payload'

import config from '../src/payload.config'
import { runPurge } from '../src/lib/sample/purge'

const payload = await getPayload({ config })
const res = await runPurge(payload)
if (res.refused) process.exit(1)
