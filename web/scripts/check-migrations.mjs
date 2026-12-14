// pnpm check:migrations — proves the committed migrations build the schema from an EMPTY database.
// e2e/int use push mode (non-production), so this is the only place the migration path runs.
// Creates a temporary database in the docker TEST container, runs `payload migrate` + `migrate:status`, drops it.
import { execFileSync, spawnSync } from 'node:child_process'
import { config } from 'dotenv'

config({ path: '.env.local' })
config({ path: '.env' })

const testUrl = process.env.DATABASE_URL_TEST
if (!testUrl) throw new Error('DATABASE_URL_TEST là bắt buộc')
const u = new URL(testUrl)
const dbName = u.pathname.replace(/^\//, '')
if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(u.hostname) || u.port !== '54329' || !dbName.includes('test')) {
  throw new Error(`check:migrations: DATABASE_URL_TEST không giống DB test local (host=${u.hostname}, port=${u.port}, db=${dbName}); dừng`)
}
const CONTAINER = 'qk-postgres-test'
const TMP = 'qk_migrate_check'
const user = decodeURIComponent(u.username)
const psql = (sql) => execFileSync('docker', ['exec', CONTAINER, 'psql', '-U', user, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-c', sql], { stdio: 'inherit' })

const tmpUrl = new URL(testUrl)
tmpUrl.pathname = `/${TMP}`
const env = { ...process.env, DATABASE_URL: tmpUrl.toString(), NODE_OPTIONS: '--no-deprecation' }
const run = (...args) => spawnSync('pnpm', ['exec', 'payload', ...args], { stdio: 'inherit', shell: true, env }).status

let code = 1
try {
  psql(`DROP DATABASE IF EXISTS ${TMP}`)
  psql(`CREATE DATABASE ${TMP}`)
  if (run('migrate') !== 0) throw new Error('payload migrate thất bại trên DB rỗng')
  // migrate:status exits 0 even when pending; capture and look for "No" in the Ran column.
  const out = spawnSync('pnpm', ['exec', 'payload', 'migrate:status'], { shell: true, env, encoding: 'utf8' })
  process.stdout.write(out.stdout ?? '')
  if (out.status !== 0 || /\bNo\b/.test(out.stdout ?? '')) throw new Error('migrate:status còn migration chưa chạy')
  // Launch scripts must never push schema into a migrated DB (that writes a `dev | -1` row to payload_migrations).
  const launch = spawnSync('pnpm', ['check:launch'], { shell: true, env, encoding: 'utf8' })
  const launchOut = `${launch.stdout ?? ''}${launch.stderr ?? ''}`
  if (!/ra mắt/.test(launchOut)) throw new Error(`check:launch không chạy được trên DB đã migrate:\n${launchOut.slice(-800)}`)
  const devRows = execFileSync(
    'docker',
    ['exec', CONTAINER, 'psql', '-U', user, '-d', TMP, '-tA', '-c', "SELECT count(*) FROM payload_migrations WHERE batch = -1 OR name = 'dev'"],
    { encoding: 'utf8' },
  ).trim()
  if (devRows !== '0') throw new Error('check:launch đã ghi dòng "dev" vào payload_migrations (push schema); phải tắt push')
  code = 0
  console.log('check:migrations: OK (migration chạy sạch trên DB rỗng, không còn pending)')
} catch (e) {
  console.error(String(e instanceof Error ? e.message : e))
} finally {
  try {
    psql(`DROP DATABASE IF EXISTS ${TMP}`)
  } catch {}
}
process.exit(code)
