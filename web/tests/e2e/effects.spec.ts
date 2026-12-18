import { expect, test } from '@playwright/test'

test('so sánh: id rác cho trạng thái trống, id trùng cho đúng 2 cột', async ({ page, request }) => {
  const empty = await page.goto('/so-sanh?ids=abc,0,,999999')
  expect(empty?.status()).toBe(200)
  await expect(page.getByText('Chưa có sản phẩm để so sánh')).toBeVisible()
  await expect(page.locator('main').getByRole('link', { name: 'Về trang chủ' })).toBeVisible()

  const items = (await (await request.get('/search-index.json')).json()) as { id: string }[]
  expect(items.length).toBeGreaterThanOrEqual(2)
  const [a, b] = [items[0].id, items[1].id]
  const res = await page.goto(`/so-sanh?ids=${a},${a},${b}`)
  expect(res?.status()).toBe(200)
  await expect(page.getByRole('heading', { name: 'So sánh sản phẩm' })).toBeVisible()
  await expect(page.getByTestId('compare-col')).toHaveCount(2)
})
