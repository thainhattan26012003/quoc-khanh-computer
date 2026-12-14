import { expect, test, type Page, type APIRequestContext } from '@playwright/test'

// Budget from the launch gate: LCP < 2.5 s and CLS < 0.1 on a mid-range phone over 4G.
// Numbers are meaningful only in isolation: this file is its own Playwright project (`pnpm test:perf`), run after the
// functional project with one worker. Also only against a production build (the default `pnpm test:e2e`); `next dev` is far slower.
const LCP_BUDGET_MS = 2500
const CLS_BUDGET = 0.1

type Item = { slug: string; name: string }

async function firstProductSlug(request: APIRequestContext): Promise<string> {
  const items = (await (await request.get('/search-index.json')).json()) as Item[]
  if (!items[0]) throw new Error('Không có sản phẩm nào trong search-index.json')
  return items[0].slug
}

async function measureVitals(page: Page, url: string) {
  // Observers must exist before any page script runs, hence addInitScript.
  await page.addInitScript(() => {
    const w = window as unknown as { __lcp: number; __cls: number }
    w.__lcp = 0
    w.__cls = 0
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) w.__lcp = e.startTime
    }).observe({ type: 'largest-contentful-paint', buffered: true })
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) {
        if (!e.hadRecentInput) w.__cls += e.value
      }
    }).observe({ type: 'layout-shift', buffered: true })
  })

  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  })
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })

  await page.goto(url, { waitUntil: 'load' })
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(1000) // let late layout shifts / the final LCP candidate land
  const vitals = await page.evaluate(() => {
    const w = window as unknown as { __lcp: number; __cls: number }
    return { lcp: w.__lcp, cls: w.__cls }
  })
  console.log(`[perf] ${url} LCP=${Math.round(vitals.lcp)}ms CLS=${vitals.cls.toFixed(4)}`)
  return vitals
}

test.describe.configure({ mode: 'serial' })

test.describe('Hiệu năng 4G (CPU x4)', () => {
  test('trang chủ: LCP < 2500ms, CLS < 0.1', async ({ page }) => {
    const { lcp, cls } = await measureVitals(page, '/')
    expect(lcp, 'LCP phải được ghi nhận').toBeGreaterThan(0)
    expect(lcp).toBeLessThan(LCP_BUDGET_MS)
    expect(cls).toBeLessThan(CLS_BUDGET)
  })

  test('trang sản phẩm: LCP < 2500ms, CLS < 0.1', async ({ page, request }) => {
    const slug = await firstProductSlug(request)
    const { lcp, cls } = await measureVitals(page, `/san-pham/${slug}`)
    expect(lcp, 'LCP phải được ghi nhận').toBeGreaterThan(0)
    expect(lcp).toBeLessThan(LCP_BUDGET_MS)
    expect(cls).toBeLessThan(CLS_BUDGET)
  })
})
