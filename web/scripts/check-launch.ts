// Run: pnpm check:launch  (exit code 1 when anything blocks the launch)
import { getPayload } from 'payload'

import config from '../src/payload.config'
import { runCheckLaunch } from '../src/lib/sample/checkLaunch'

const payload = await getPayload({ config })
const { code, problems } = await runCheckLaunch(payload)
if (code) {
  console.error('Chưa sẵn sàng ra mắt:')
  for (const p of problems) console.error(` - ${p}`)
  process.exit(1)
}
console.log('Sẵn sàng ra mắt: không còn dữ liệu mẫu, cài đặt đủ.')
