import { expect, test } from '@playwright/test'

test('header có bóng khi cuộn', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  const header = page.locator('header').first()
  await expect(header).not.toHaveAttribute('data-scrolled', /.*/)
  await page.evaluate(() => window.scrollTo(0, 400))
  await expect(header).toHaveAttribute('data-scrolled', '')
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(header).not.toHaveAttribute('data-scrolled', /.*/)
})
