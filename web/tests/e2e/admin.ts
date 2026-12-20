import type { Page } from '@playwright/test'

/**
 * One admin account per Playwright worker. Payload keeps a user's sessions in the user row and every login does a
 * read-modify-write of that list (payload/dist/auth/sessions.js addSessionToUser), so two workers logging in the same
 * account at once overwrite each other's session: the loser's JWT then names a session that is gone (403, or the admin
 * bounces to the login page). scripts/e2e-prepare.ts creates e2e-admin-0 … e2e-admin-<ADMIN_SLOTS - 1>.
 *
 * TEST_PARALLEL_INDEX is set by Playwright in each worker process (0 … workers - 1, reused when a worker restarts),
 * so this is readable at module load.
 */
export const ADMIN_SLOTS = 16
const slot = Number(process.env.TEST_PARALLEL_INDEX ?? 0)
if (!Number.isInteger(slot) || slot < 0 || slot >= ADMIN_SLOTS) {
  throw new Error(`Chỉ có ${ADMIN_SLOTS} tài khoản e2e: chạy với --workers ≤ ${ADMIN_SLOTS}`)
}

export const ADMIN = { email: `e2e-admin-${slot}@test.local`, password: 'e2e-admin-pass-1' }

export async function adminLogin(page: Page) {
  await page.goto('/admin/login')
  await page.fill('#field-email', ADMIN.email)
  await page.fill('#field-password', ADMIN.password)
  await page.click('button[type="submit"]')
  await page.waitForURL(/\/admin(\/)?$/)
}
