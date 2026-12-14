// Optional: run the e2e specs against an already-running PRODUCTION server (next build && next start), where
// `use cache` + revalidateTag behave differently from `next dev`. See the "prod e2e" note in the task-11 report.
//   E2E_PROD_URL=http://localhost:3200 pnpm exec playwright test --config=playwright.prod.config.ts -g "price changes"
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  reporter: 'list',
  use: { baseURL: process.env.E2E_PROD_URL ?? 'http://localhost:3200' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
