import { defineConfig, devices } from '@playwright/test'
import { config } from 'dotenv'

config({ path: '.env.local' })
config({ path: '.env' })

const PORT = Number(process.env.E2E_PORT || 3100)
const testUrl = process.env.DATABASE_URL_TEST ?? ''

export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : 2,
  reporter: process.env.CI ? 'github' : 'list',
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', testIgnore: /perf\.spec\.ts/, use: { ...devices['Desktop Chrome'] } },
    // LCP/CLS under throttling are only meaningful in isolation: runs after the functional project, one worker.
    { name: 'perf', testMatch: /perf\.spec\.ts/, dependencies: ['chromium'], use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: 'node tests/e2e/serve.mjs',
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 600_000, // prod mode includes `next build`
    env: {
      // serve.mjs forces DATABASE_URL to the test DB; e2e never reaches the dev DB.
      DATABASE_URL_TEST: testUrl,
      E2E_PORT: String(PORT),
      E2E_MODE: process.env.E2E_MODE === 'dev' ? 'dev' : 'prod',
      NEXT_DIST_DIR: '.next-e2e',
      NEXT_PUBLIC_SITE_URL: `http://localhost:${PORT}`,
    },
  },
})
