import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

import { adminLogin } from './admin'

// Hộp thư (/admin/hop-thu). scripts/e2e-prepare.ts gieo một hội thoại Messenger đang chờ người của "Khách E2E", tin khách
// cuối lúc chuẩn bị chạy (còn trong cửa sổ 24 giờ). Câu trả lời đi qua mock Zernio (tests/e2e/zernioMock.mjs, serve.mjs).
const CUSTOMER = 'Khách E2E'
const QUESTION = 'Card RTX 4060 còn hàng không ạ?'

/**
 * Id hội thoại đã gieo. Đặt lại "Chờ người" (POST status take_over) để mỗi test không phụ thuộc test khác: test trả lời
 * chuyển hội thoại về "Bot".
 */
async function seededConversation(page: Page): Promise<number> {
  const res = await page.request.get('/api/staff/inbox?kenh=messenger')
  expect(res.ok(), await res.text()).toBe(true)
  const { rows } = (await res.json()) as { rows: { id: number; customerName: string | null }[] }
  const row = rows.find((r) => r.customerName === CUSTOMER)
  expect(row, 'e2e-prepare phải gieo hội thoại của Khách E2E').toBeDefined()
  const set = await page.request.post(`/api/staff/inbox/${row!.id}/status`, { data: { action: 'take_over' } })
  expect(set.ok(), await set.text()).toBe(true)
  return row!.id
}

const threadOf = (page: Page) => page.getByRole('region', { name: CUSTOMER, exact: true })
const listOf = (page: Page) => page.getByRole('region', { name: 'Danh sách hội thoại' })

test('menu có Hộp thư và huy hiệu', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  await seededConversation(page)
  await page.goto('/admin/hop-thu')
  await expect(page.getByRole('heading', { level: 1, name: 'Hộp thư' })).toBeVisible()
  const item = page.getByRole('navigation', { name: 'Quản trị' }).getByRole('link', { name: /^Hộp thư(,|$)/ })
  await expect(item).toHaveAttribute('aria-current', 'page')
  const badge = item.getByTestId('nav-badge')
  await expect(badge).toBeVisible()
  expect(Number((await badge.textContent())?.replace(/\D/g, ''))).toBeGreaterThanOrEqual(1)
  await expect(item).toHaveAccessibleName(/^Hộp thư, \d+ hội thoại chờ$/)
})

test('mở hội thoại và trả lời', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  await seededConversation(page)
  await page.goto('/admin/hop-thu')
  const row = listOf(page).getByRole('link', { name: new RegExp(CUSTOMER) })
  await expect(row).toContainText('Chờ người')
  await row.click()
  await expect(page).toHaveURL(/\/admin\/hop-thu\?(.*&)?id=\d+$/)

  const thread = threadOf(page)
  await expect(thread.getByText(QUESTION)).toBeVisible()
  // Màn rộng: danh sách và luồng tin cạnh nhau, không cần link về danh sách.
  await expect(listOf(page)).toBeVisible()
  await expect(page.getByRole('link', { name: '← Hộp thư' })).toBeHidden()
  await expect(thread.getByText('Bot chuyển vì: bot không có câu trả lời')).toBeVisible()
  await expect(thread.getByTestId('thread-status')).toHaveText('Chờ người')
  await expect(thread.getByText(/^Còn trả lời được tới \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/)).toBeVisible()

  const box = thread.getByRole('textbox', { name: 'Trả lời' })
  await box.fill('Dạ còn ạ')
  await thread.getByRole('button', { name: 'Gửi' }).click()
  // CI chạy lại test (retries) thì có thể có hai tin "Dạ còn ạ": lấy tin mới nhất.
  const sent = thread.getByRole('listitem').filter({ hasText: 'Dạ còn ạ' }).last()
  await expect(sent).toContainText('Bạn trả lời')
  await expect(box).toHaveValue('')
  await expect(thread.getByTestId('thread-status')).toHaveText('Bot')
  // Danh sách bên trái cũng cập nhật (router.refresh sau khi gửi).
  await expect(row).toContainText('Bot')
  await expect(row).toContainText('Dạ còn ạ')
})

test('trả lời công khai một bình luận', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  const res = await page.request.get('/api/staff/inbox?kenh=comment')
  expect(res.ok(), await res.text()).toBe(true)
  const { rows } = (await res.json()) as { rows: { id: number; customerName: string | null }[] }
  const row = rows.find((r) => r.customerName === 'Khách Bình Luận')
  expect(row, 'e2e-prepare phải gieo hội thoại bình luận của Khách Bình Luận').toBeDefined()
  await page.goto(`/admin/hop-thu?id=${row!.id}`)

  const thread = page.getByRole('region', { name: 'Khách Bình Luận', exact: true })
  const link = thread.getByRole('link', { name: 'Mở bài trên Facebook' })
  await expect(link).toHaveAttribute('href', 'https://www.facebook.com/e2e-page/posts/1')
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(thread.getByText('Bán card RTX 4060 mới 100%')).toBeVisible()
  await expect(thread.getByRole('button', { name: 'Trả lời công khai' })).toBeVisible()

  await thread.getByRole('textbox', { name: 'Trả lời' }).fill('Dạ còn hàng ạ')
  // Còn quyền nhắn riêng (bình luận mới, chưa nhắn riêng): nút bật khi đã có chữ, không có dòng giải thích.
  await expect(thread.getByRole('button', { name: 'Nhắn riêng' })).toBeEnabled()
  await expect(thread.getByText('Đã nhắn riêng hoặc đã quá 7 ngày')).toHaveCount(0)
  await thread.getByRole('button', { name: 'Trả lời công khai' }).click()
  const sent = thread.getByRole('listitem').filter({ hasText: 'Dạ còn hàng ạ' }).last()
  await expect(sent).toContainText('Bạn trả lời')
})

test('đổi trạng thái bằng nút', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  const id = await seededConversation(page)
  await page.goto(`/admin/hop-thu?id=${id}`)
  const thread = threadOf(page)
  const status = thread.getByTestId('thread-status')
  await expect(status).toHaveText('Chờ người')
  // Đang chờ người: không có nút "Tôi trả lời" (không đổi gì).
  await expect(thread.getByRole('button', { name: 'Tôi trả lời' })).toHaveCount(0)

  await thread.getByRole('button', { name: 'Xong' }).click()
  await expect(status).toHaveText('Xong')
  await expect(thread.getByRole('button', { name: 'Xong' })).toHaveCount(0)
  // Nút vừa bấm đã biến mất: tiêu điểm ở tên khách, không rơi xuống <body>.
  await expect(thread.getByRole('heading', { level: 2, name: CUSTOMER })).toBeFocused()
  await expect(listOf(page).getByRole('link', { name: new RegExp(CUSTOMER) })).toContainText('Xong')

  // Không bấm "Giao lại cho bot" ở đây: nó xóa lý do chuyển người mà test trả lời kiểm (test phải chạy lại được).
  await thread.getByRole('button', { name: 'Tôi trả lời' }).click()
  await expect(status).toHaveText('Chờ người')
  await expect(thread.getByRole('button', { name: 'Tôi trả lời' })).toHaveCount(0)
})

test.describe('màn hẹp, cảm ứng', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })

  test('màn hẹp chỉ hiện luồng tin', async ({ page }) => {
    await adminLogin(page)
    const id = await seededConversation(page)
    await page.goto(`/admin/hop-thu?id=${id}`)
    const thread = threadOf(page)
    await expect(thread.getByText(QUESTION)).toBeVisible()
    await expect(listOf(page)).toBeHidden()
    const back = page.getByRole('link', { name: '← Hộp thư' })
    await expect(back).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)

    // Vùng bấm 44px trên màn cảm ứng: link về danh sách, nút đổi trạng thái, nút Gửi.
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true)
    expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    for (const name of ['Giao lại cho bot', 'Xong', 'Gửi'])
      expect((await thread.getByRole('button', { name }).boundingBox())!.height, name).toBeGreaterThanOrEqual(44)

    await back.click()
    await expect(page).toHaveURL(/\/admin\/hop-thu$/)
    const row = listOf(page).getByRole('link', { name: new RegExp(CUSTOMER) })
    await expect(row).toBeVisible()
    expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  })
})

test('axe không có lỗi', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await adminLogin(page)
  const id = await seededConversation(page)
  await page.goto(`/admin/hop-thu?id=${id}`)
  await expect(threadOf(page).getByText(QUESTION)).toBeVisible()
  const results = await new AxeBuilder({ page })
    .exclude('nextjs-portal')
    .exclude('nav[aria-label="Quản trị"]')
    .analyze()
  const serious = results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
  expect(serious).toEqual([])
})
