import AxeBuilder from '@axe-core/playwright'
import { expect, test, type APIRequestContext, type Page, type Route } from '@playwright/test'

import { WEB_AI_NOTICE, WEB_HANDOFF_TEXT, WEB_LIMIT_TEXT, WEB_NIGHT_TEXT, WEB_OFF_TEXT, WEB_WELCOME } from '../../src/lib/inbox/copy'
import { ADMIN } from './admin'

// Khung chat trên web. /api/chat luôn bị chặn bằng page.route trả kết quả dựng sẵn: e2e không bao giờ gọi Claude (serve.mjs
// còn để trống ANTHROPIC_API_KEY của server). Khung chat mặc định tắt; scripts/e2e-prepare.ts bật ô "Hiện khung chat trên
// web" (webChatEnabled), test cuối file tắt rồi bật lại. Câu chào Zalo mặc định theo zaloGreeting mà e2e-prepare gieo
// ("Chào cửa hàng").
const DEFAULT_ZALO_TEXT = 'Chào cửa hàng, em cần tư vấn.'
const NETWORK_ERROR_TEXT = 'Gửi không được, anh/chị thử lại hoặc nhắn Zalo cửa hàng.'

const launcher = (page: Page) => page.getByRole('button', { name: 'Mở trợ lý tư vấn' })
const dialog = (page: Page) => page.getByRole('dialog', { name: 'Trợ lý tư vấn' })
const input = (page: Page) => dialog(page).getByRole('textbox', { name: 'Câu hỏi của anh/chị' })

type Answer = { status?: number; json?: unknown; abort?: true }

/** Chặn /api/chat: mỗi request lấy câu trả lời kế tiếp trong danh sách (câu cuối dùng lại). Trả về các body đã gửi. */
async function answer(page: Page, ...answers: Answer[]) {
  const sent: unknown[] = []
  await page.route('**/api/chat', async (route: Route) => {
    const a = answers[Math.min(sent.length, answers.length - 1)]
    sent.push(route.request().postDataJSON())
    if (a.abort) return route.abort('failed')
    return route.fulfill({ status: a.status ?? 200, json: a.json })
  })
  return sent
}

async function openChat(page: Page, path = '/') {
  await page.goto(path)
  await launcher(page).click()
  await expect(dialog(page)).toBeVisible()
}

async function ask(page: Page, text: string) {
  await input(page).fill(text)
  await input(page).press('Enter')
}

async function firstProductSlug(request: APIRequestContext): Promise<string> {
  const items = (await (await request.get('/search-index.json')).json()) as { slug: string }[]
  expect(items[0], 'search-index.json phải có sản phẩm').toBeDefined()
  return items[0].slug
}

type Box = { x: number; y: number; width: number; height: number }
const overlaps = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

/** Các thanh cố định đang hiện, dính đáy màn hình (BottomBar, thanh mua của BuyBox...). */
const bottomBars = (page: Page) =>
  page.evaluate(() =>
    [...document.body.querySelectorAll('*')].flatMap((el) => {
      const s = getComputedStyle(el)
      if (s.position !== 'fixed' || s.display === 'none' || s.visibility === 'hidden') return []
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0 || r.bottom < window.innerHeight - 1 || r.top < window.innerHeight / 2) return []
      return [{ name: el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 40) ?? el.tagName, x: r.x, y: r.y, width: r.width, height: r.height }]
    }),
  )

const settle = (page: Page) => page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)))

test('mở khung chat, gửi câu và thấy trả lời', async ({ page }) => {
  let release!: () => void
  const gate = new Promise<void>((r) => (release = r))
  const sent: unknown[] = []
  await page.route('**/api/chat', async (route) => {
    sent.push(route.request().postDataJSON())
    await gate
    await route.fulfill({ json: { kind: 'reply', text: 'Dạ còn hàng ạ' } })
  })
  await openChat(page)
  const d = dialog(page)
  await expect(d.getByText(WEB_WELCOME)).toBeVisible()
  // Khách biết đang nói với máy và chat được lưu, xử lý bằng AI (spec mục F).
  await expect(d.getByText(WEB_AI_NOTICE)).toBeVisible()
  await expect(d).toHaveAccessibleDescription(`${WEB_AI_NOTICE} ${WEB_WELCOME}`)
  await expect(input(page)).toBeFocused()
  await expect(input(page)).toHaveAttribute('maxlength', '500')
  await expect(d.getByRole('log')).toHaveAttribute('aria-live', 'polite')

  await ask(page, '  Chuột G304 còn hàng không?  ')
  await expect(d.getByText('Chuột G304 còn hàng không?')).toBeVisible()
  await expect(input(page)).toHaveValue('')
  await expect(input(page)).toBeFocused()
  // Đang chờ: người đọc màn hình nghe "Đang trả lời…", và câu thứ hai chưa được gửi (không gửi đôi).
  await expect(d.getByRole('log').getByText('Đang trả lời…')).toHaveCount(1)
  await ask(page, 'Câu thứ hai')
  const sendButton = d.getByRole('button', { name: 'Gửi', exact: true })
  await expect(sendButton).toHaveAttribute('aria-disabled', 'true')
  await sendButton.click({ force: true }) // Playwright không bấm nút aria-disabled nếu không ép; người thật thì bấm được
  await expect(input(page)).toBeFocused()
  expect(sent).toHaveLength(1)

  release()
  await expect(d.getByText('Dạ còn hàng ạ')).toBeVisible()
  await expect(d.getByRole('log').getByText('Đang trả lời…')).toHaveCount(0)
  await expect(input(page)).toHaveValue('Câu thứ hai')
  await expect(input(page)).toBeFocused()
  expect(sent).toHaveLength(1)
  const session = await page.evaluate(() => localStorage.getItem('qk-chat-session'))
  expect(session).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  expect(sent[0]).toEqual({ session, text: 'Chuột G304 còn hàng không?' })

  // Bấm nút Gửi bằng chuột: gửi, tiêu điểm vẫn ở ô nhập; câu sau dùng lại đúng phiên đã lưu.
  await expect(sendButton).toHaveAttribute('aria-disabled', 'false')
  await sendButton.click()
  await expect(d.getByText('Dạ còn hàng ạ')).toHaveCount(2)
  await expect(input(page)).toBeFocused()
  expect(sent[1]).toEqual({ session, text: 'Câu thứ hai' })
})

test('link của cửa hàng trong câu trả lời bấm được, mở cùng thẻ; link ngoài chỉ là chữ', async ({ page, request, baseURL }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const url = `${baseURL}/san-pham/${await firstProductSlug(request)}`
  await answer(page, { json: { kind: 'reply', text: `Dạ có ạ: ${url}. Hãng có bài ở https://example.com/g304 nhé.` } })
  await openChat(page)
  await ask(page, 'Có G304 không?')
  const d = dialog(page)
  const link = d.getByRole('link', { name: url, exact: true })
  await expect(link).toHaveAttribute('href', url)
  expect(await link.getAttribute('target')).toBeNull()
  await expect(d.getByRole('link')).toHaveCount(1)
  await expect(d.getByText('https://example.com/g304', { exact: false })).toBeVisible()
  await link.click()
  await expect(page).toHaveURL(url)
  expect(page.context().pages()).toHaveLength(1)
  // Chuyển trang phía trình duyệt: khung nổi vẫn mở, hội thoại còn.
  await expect(d.getByText('Có G304 không?')).toBeVisible()
})

test('điện thoại: bấm link thì tấm chat đóng để thấy trang, mở lại vẫn còn hội thoại', async ({ page, request, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const url = `${baseURL}/san-pham/${await firstProductSlug(request)}`
  await answer(page, { json: { kind: 'reply', text: `Dạ có ạ: ${url}` } })
  await openChat(page)
  await ask(page, 'Có G304 không?')
  await dialog(page).getByRole('link', { name: url, exact: true }).click()
  await expect(page).toHaveURL(url)
  await expect(dialog(page)).toBeHidden()
  await expect(launcher(page)).toBeFocused()
  await launcher(page).click()
  await expect(dialog(page).getByText('Có G304 không?')).toBeVisible()
})

test('chuyển Zalo có nút Nhắn Zalo cửa hàng', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  // zalo.me chuyển sang trang đăng nhập: chặn mạng để địa chỉ cửa sổ mới giữ đúng địa chỉ app mở.
  await context.route(/zalo\.me/, (r) => r.fulfill({ body: 'ok', contentType: 'text/html' }))
  const zaloText = 'Chào cửa hàng. Card RTX 5090 bao nhiêu?'
  await answer(page, { json: { kind: 'zalo', text: WEB_HANDOFF_TEXT, zaloText } })
  await openChat(page)
  await ask(page, 'Card RTX 5090 bao nhiêu?')
  const d = dialog(page)
  await expect(d.getByText(WEB_HANDOFF_TEXT)).toBeVisible()
  const popup = page.waitForEvent('popup')
  await d.getByRole('button', { name: 'Nhắn Zalo cửa hàng' }).click()
  expect((await popup).url()).toContain('https://zalo.me/')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(zaloText)
})

test('giờ nghỉ, quá tải (429) và lỗi mạng: hiện câu báo và nút Zalo với câu chào mặc định', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await context.route(/zalo\.me/, (r) => r.fulfill({ body: 'ok', contentType: 'text/html' }))
  await answer(page, { json: { kind: 'night', text: WEB_NIGHT_TEXT } }, { status: 429, json: { error: 'rate_limited' } }, { abort: true })
  await openChat(page)
  const d = dialog(page)
  const zalo = d.getByRole('button', { name: 'Nhắn Zalo cửa hàng' })
  const cases = [
    ['Còn mở không?', WEB_NIGHT_TEXT],
    ['Hỏi lần nữa', WEB_LIMIT_TEXT],
    ['Hỏi lần ba', NETWORK_ERROR_TEXT],
  ] as const
  for (const [i, [question, text]] of cases.entries()) {
    await ask(page, question)
    await expect(d.getByText(text)).toBeVisible()
    await expect(zalo).toHaveCount(i + 1)
    await expect(input(page)).toBeEnabled()
    await expect(input(page)).toBeFocused()
  }
  await page.evaluate(() => navigator.clipboard.writeText(''))
  const popup = page.waitForEvent('popup')
  await zalo.last().click()
  await popup
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(DEFAULT_ZALO_TEXT)
})

test('không có trả lời sau 45 giây thì báo lỗi kèm nút Zalo', async ({ page }) => {
  // Request treo (mạng chết giữa chừng): giờ của trang là giờ giả, tua 45 giây thay vì chờ thật.
  let calls = 0
  await page.route('**/api/chat', () => {
    calls++
  })
  await page.clock.install()
  await openChat(page)
  await ask(page, 'Còn RAM 16GB không?')
  const d = dialog(page)
  await expect(d.getByRole('log').getByText('Đang trả lời…')).toHaveCount(1)
  await page.clock.fastForward(40_000)
  await expect(d.getByRole('log').getByText('Đang trả lời…')).toHaveCount(1)
  await page.clock.fastForward(5_000)
  await expect(d.getByText(NETWORK_ERROR_TEXT)).toBeVisible()
  await expect(d.getByRole('button', { name: 'Nhắn Zalo cửa hàng' })).toBeVisible()
  await expect(d.getByRole('log').getByText('Đang trả lời…')).toHaveCount(0)
  await expect(input(page)).toBeFocused()
  expect(calls).toBe(1)
  await page.unrouteAll({ behavior: 'ignoreErrors' })
})

for (const width of [1280, 390]) {
  test(`Esc đóng và trả tiêu điểm về nút mở (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await escAndClose(page)
  })
}

test('điện thoại: khung chat là tấm modal, Tab không ra trang phía sau, chạm nền mờ thì đóng', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await launcher(page).click()
  await expect(input(page)).toBeFocused()
  expect(await dialog(page).evaluate((d) => d.matches(':modal'))).toBe(true)
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab')
    const inside = await page.evaluate(() => {
      const a = document.activeElement
      return !a || a === document.body || !!a.closest('dialog')
    })
    expect(inside, `Tab lần ${i + 1}`).toBe(true)
  }
  await page.mouse.click(195, 40) // nền mờ phía trên tấm
  await expect(dialog(page)).toBeHidden()
  await expect(launcher(page)).toBeFocused()
})

async function escAndClose(page: Page) {
  await answer(page, { json: { kind: 'reply', text: 'Dạ còn hàng ạ' } })
  await page.goto('/')
  await launcher(page).focus()
  await page.keyboard.press('Enter')
  await expect(input(page)).toBeFocused()
  // Màn rộng: khung nổi, trang vẫn dùng được; điện thoại: tấm modal.
  const width = page.viewportSize()!.width
  expect(await dialog(page).evaluate((d) => d.matches(':modal'))).toBe(width < 600)
  await ask(page, 'Còn RAM 16GB không?')
  await expect(dialog(page).getByText('Dạ còn hàng ạ')).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
  await expect(launcher(page)).toBeFocused()

  // Mở lại: hội thoại của lần xem trang này còn nguyên, tiêu điểm lại vào ô nhập.
  await page.keyboard.press('Enter')
  await expect(input(page)).toBeFocused()
  await expect(dialog(page).getByText('Còn RAM 16GB không?')).toBeVisible()
  await expect(dialog(page).getByText('Dạ còn hàng ạ')).toBeVisible()

  await dialog(page).getByRole('button', { name: 'Đóng', exact: true }).click()
  await expect(dialog(page)).toBeHidden()
  await expect(launcher(page)).toBeFocused()
}

test('nút không che thanh dưới', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const slug = await firstProductSlug(request)
  for (const path of ['/', `/san-pham/${slug}`]) {
    await page.goto(path)
    await expect(launcher(page)).toBeVisible()
    await settle(page)
    const box = (await launcher(page).boundingBox())!
    const bars = await bottomBars(page)
    expect(bars.length, `${path}: phải có thanh dưới`).toBeGreaterThan(0)
    for (const bar of bars) expect(overlaps(box, bar), `${path}: nút chat giao với "${bar.name}"`).toBe(false)
  }
})

test('nút không che khay so sánh (390px) và thanh mua ghim trên desktop (1280px)', async ({ page, request }) => {
  const items = (await (await request.get('/search-index.json')).json()) as { id: string; slug: string }[]
  await page.addInitScript((id) => localStorage.setItem('qk-compare', JSON.stringify([id])), items[0].id)
  await page.setViewportSize({ width: 390, height: 844 })
  const shown = page.waitForResponse((r) => new URL(r.url()).pathname === '/cart-items.json')
  await page.goto('/')
  const res = await shown
  expect(res.status()).toBe(200)
  expect(((await res.json()) as { items: { id: string }[] }).items.map((i) => i.id)).toContain(items[0].id)
  const tray = page.getByTestId('compare-tray')
  await expect(tray).toHaveAttribute('aria-hidden', 'false')
  await expect(launcher(page)).toBeVisible()
  await settle(page)
  expect(overlaps((await launcher(page).boundingBox())!, (await tray.boundingBox())!), 'nút chat giao với khay so sánh').toBe(false)

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(`/san-pham/${items[0].slug}`)
  await expect(launcher(page)).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const bar = page.getByTestId('sticky-buy')
  await expect(bar).not.toHaveAttribute('aria-hidden', 'true')
  await settle(page)
  expect(overlaps((await launcher(page).boundingBox())!, (await bar.boundingBox())!), 'nút chat giao với thanh mua').toBe(false)
})

test('vùng bấm ít nhất 44px trên điện thoại', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await answer(page, { json: { kind: 'off', text: WEB_OFF_TEXT } })
  await page.goto('/')
  await expect(launcher(page)).toBeVisible()
  await settle(page)
  const box = (await launcher(page).boundingBox())!
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
  await launcher(page).click()
  await ask(page, 'Còn mở không?')
  const d = dialog(page)
  await expect(d.getByText(WEB_OFF_TEXT)).toBeVisible()
  await expect(d.getByRole('button', { name: 'Nhắn Zalo cửa hàng' })).toBeVisible()
  await settle(page) // tấm còn đang trượt lên thì hộp bao lệch phần lẻ pixel
  for (const name of ['Đóng', 'Gửi', 'Nhắn Zalo cửa hàng']) {
    const b = (await d.getByRole('button', { name, exact: true }).boundingBox())!
    expect(Math.min(b.width, b.height), name).toBeGreaterThanOrEqual(44)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})

test('chưa bấm thì chưa tải khung chat', async ({ page }) => {
  // Chặn và đếm /api/chat: lỡ có lần gọi thì không tới server (không bao giờ gọi Claude), và test vẫn thấy.
  const chatCalls: string[] = []
  await page.route('**/api/chat', (route) => {
    chatCalls.push(route.request().url())
    return route.fulfill({ json: { kind: 'reply', text: 'Dạ' } })
  })
  // Mã của khung chat (ChatPanel) là chunk riêng: nhận ra bằng khóa localStorage chỉ khung chat dùng.
  const scripts: Promise<string>[] = []
  page.on('response', (r) => {
    if (r.request().resourceType() === 'script') scripts.push(r.text().catch(() => ''))
  })
  await page.goto('/')
  await expect(launcher(page)).toBeVisible()
  await page.waitForLoadState('networkidle')
  await expect(page.locator('[aria-label="Trợ lý tư vấn"]')).toHaveCount(0)
  const before = await Promise.all(scripts)
  expect(before.length).toBeGreaterThan(0)
  expect(before.some((t) => t.includes('qk-chat-session')), 'mã khung chat đã tải trước khi bấm').toBe(false)
  expect(chatCalls).toEqual([])

  const n = scripts.length
  await launcher(page).click()
  await expect(dialog(page)).toBeVisible()
  const after = await Promise.all(scripts.slice(n))
  expect(after.some((t) => t.includes('qk-chat-session')), 'bấm thì tải mã khung chat').toBe(true)
  expect(chatCalls, 'mở khung chat không gọi API').toEqual([])
})

for (const width of [390, 1280]) {
  test(`axe không có lỗi khi khung chat đang mở (${width}px)`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 844 })
    await answer(page, { json: { kind: 'reply', text: `Dạ có ạ: ${baseURL}/tim-kiem?q=g304` } }, { json: { kind: 'zalo', text: WEB_HANDOFF_TEXT, zaloText: 'Chào cửa hàng. Có G304 không?' } })
    await openChat(page)
    await ask(page, 'Có G304 không?')
    await expect(dialog(page).getByRole('link')).toHaveCount(1)
    await ask(page, 'Giá bao nhiêu?')
    await expect(dialog(page).getByRole('button', { name: 'Nhắn Zalo cửa hàng' })).toBeVisible()
    await settle(page)
    const results = await new AxeBuilder({ page }).exclude('nextjs-portal').analyze()
    const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
    // Trong khung chat thì không có lỗi nào, kể cả mức nhẹ.
    const inDialog = await new AxeBuilder({ page }).include('dialog[aria-label="Trợ lý tư vấn"]').analyze()
    expect(inDialog.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
  })
}

test('tắt ô "Hiện khung chat trên web" thì không có nút chat và API chat báo tắt', async ({ page, request }) => {
  const login = await request.post('/api/users/login', { data: ADMIN })
  expect(login.ok(), await login.text()).toBe(true)
  const { token } = (await login.json()) as { token: string }
  const setWebChat = async (on: boolean) => {
    const r = await request.post('/api/globals/site-settings', { data: { webChatEnabled: on }, headers: { Authorization: `JWT ${token}` } })
    expect(r.ok(), await r.text()).toBe(true)
  }
  // Nút chat là client component: layout có dựng nó thì dữ liệu RSC trong HTML có tham chiếu "ChatLauncher". Đọc HTML từ
  // server, không phụ thuộc lúc trang hydrate xong.
  const rendered = async () => (await (await request.get('/')).text()).includes('ChatLauncher')
  expect(await rendered(), 'e2e-prepare bật sẵn khung chat').toBe(true)

  await setWebChat(false)
  try {
    // Cài đặt đọc qua cache (tag settings), lưu cài đặt thì xóa cache: chờ trang dựng lại.
    await expect.poll(rendered, { timeout: 30_000 }).toBe(false)
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    await expect(launcher(page)).toHaveCount(0)
    // Server cũng tắt: không lưu, không gọi bot (tests/int/webChat.int.spec.ts kiểm chi tiết).
    const res = await request.post('/api/chat', { data: { session: crypto.randomUUID(), text: 'Còn hàng không?' } })
    expect(res.status()).toBe(200)
    expect(await res.json()).toEqual({ kind: 'off', text: WEB_OFF_TEXT })
  } finally {
    await setWebChat(true)
  }
  await expect.poll(rendered, { timeout: 30_000 }).toBe(true)
  await page.goto('/')
  await expect(launcher(page)).toBeVisible()
})
