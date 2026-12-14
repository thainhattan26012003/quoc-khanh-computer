// Playwright webServer command. Order matters: Playwright starts webServer BEFORE globalSetup and
// health-checks it with a request, which would fill the `use cache` entries with pre-seed data.
// So: docker test DB up -> seed + fake settings -> only then start the server on the test DB.
// E2E_MODE=prod (default): `next build` (distDir .next-e2e) + `next start`, like production (`use cache` + revalidateTag
// behave as deployed, no on-demand compile races). E2E_MODE=dev: `next dev` (pnpm test:e2e:dev).
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import net from 'node:net'

const testUrl = process.env.DATABASE_URL_TEST
if (!testUrl) throw new Error('DATABASE_URL_TEST là bắt buộc để chạy e2e')
const port = Number(process.env.E2E_PORT || 3100)
const mode = process.env.E2E_MODE === 'dev' ? 'dev' : 'prod'

function waitForPort(p, timeoutMs) {
  const start = Date.now()
  return new Promise((resolve, reject) => {
    const tryOnce = () => {
      const s = net.connect(p, '127.0.0.1')
      s.once('connect', () => {
        s.destroy()
        resolve()
      })
      s.once('error', () => {
        s.destroy()
        if (Date.now() - start > timeoutMs) reject(new Error(`Cổng ${p} không mở sau ${timeoutMs}ms`))
        else setTimeout(tryOnce, 500)
      })
    }
    tryOnce()
  })
}

// Never let the dev DB leak in: both children only ever see the test URL.
const env = { ...process.env, DATABASE_URL: testUrl, SHOW_SAMPLE: '1', NODE_OPTIONS: '--no-deprecation' }

execFileSync('docker', ['compose', '-f', 'docker-compose.test.yml', 'up', '-d', 'postgres-test'], { stdio: 'inherit' })
await waitForPort(Number(new URL(testUrl).port || 5432), 60_000)

const prepare = () => spawnSync('pnpm', ['exec', 'payload', 'run', 'scripts/e2e-prepare.ts'], { stdio: 'inherit', shell: true, env })
let r = prepare()
if (r.status !== 0) r = prepare() // postgres may accept TCP a moment before it accepts queries
if (r.status !== 0) throw new Error('e2e-prepare thất bại')

if (mode === 'prod') {
  // Build AFTER prepare: static generation reads the seeded test DB.
  const build = spawnSync('pnpm', ['exec', 'next', 'build'], {
    stdio: 'inherit',
    shell: true,
    env: { ...env, DATABASE_POOL_MAX: '5', NODE_OPTIONS: '--no-deprecation --max-old-space-size=8000' },
  })
  if (build.status !== 0) throw new Error('next build (e2e) thất bại')
}
const server = spawn('pnpm', ['exec', 'next', mode === 'prod' ? 'start' : 'dev', '-p', String(port)], { stdio: 'inherit', shell: true, env })
server.on('exit', (code) => process.exit(code ?? 0))
