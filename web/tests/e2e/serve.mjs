// Playwright webServer command. Order matters: Playwright starts webServer BEFORE globalSetup and
// health-checks it with a request, which would fill the `use cache` entries with pre-seed data.
// So: docker test DB up -> seed + fake settings -> only then start the server on the test DB.
// E2E_MODE=prod (default): `next build` (distDir .next-e2e) + `next start`, like production (`use cache` + revalidateTag
// behave as deployed, no on-demand compile races). E2E_MODE=dev: `next dev` (pnpm test:e2e:dev).
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import net from 'node:net'

import { startZernioMock } from './zernioMock.mjs'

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
// Same for media: e2e-prepare creates and deletes uploads, so the S3 bucket settings (if any) are blanked, not just
// left out. An empty value also stops .env.local from filling them back in (dotenv and Next keep a variable that is
// already set), and Payload stores files on local disk when S3_BUCKET is empty.
const S3_KEYS = ['S3_BUCKET', 'S3_ENDPOINT', 'S3_REGION', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'] // payload.config.ts
const noBucket = Object.fromEntries([...S3_KEYS, ...Object.keys(process.env).filter((k) => k.startsWith('S3_'))].map((k) => [k, '']))
// Zernio (Hộp thư) is the fake in zernioMock.mjs, started here before anything else so a busy port fails fast: the
// server never sends a real Messenger message, whatever .env.local holds (a variable already set wins over it).
const ZERNIO_MOCK_PORT = 3298
const env = {
  ...process.env,
  ...noBucket,
  DATABASE_URL: testUrl,
  SHOW_SAMPLE: '1',
  NODE_OPTIONS: '--no-deprecation',
  ZERNIO_API_BASE: `http://127.0.0.1:${ZERNIO_MOCK_PORT}`,
  ZERNIO_API_KEY: 'e2e',
  // Không bao giờ gọi Claude thật từ e2e, dù .env.local có khóa: bot lỗi ngay (chuyển người) thay vì tốn tiền.
  ANTHROPIC_API_KEY: '',
}

await startZernioMock(ZERNIO_MOCK_PORT).catch((err) => {
  throw new Error(`Mock Zernio không mở được cổng ${ZERNIO_MOCK_PORT}: ${err.message}`)
})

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
