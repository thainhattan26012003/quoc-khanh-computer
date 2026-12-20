import { expect, type Locator } from '@playwright/test'

/**
 * Thân trang quản trị đến sau qua Suspense: Next chèn phần mới vào một khối ẩn trước, rồi mới thay chỗ, nên trong một
 * lúc có hai bản (bản ẩn đến trước). Đợi có đúng một bản đang hiện, rồi đợi bản ẩn đi hết: bỏ qua bản ẩn tạm thời mà
 * vẫn bắt lỗi nếu nội dung bị lặp thật (`filter({ visible: true })` một mình thì che mất lỗi đó). getByRole tự bỏ phần
 * tử ẩn; getByText, getByTestId, getByLabel thì không.
 *
 * Chỉ dùng sau khi tải hẳn trang (page.goto). Sau một lần chuyển trang phía trình duyệt (router.push/replace, bấm Link)
 * Next 16 (cacheComponents) giữ cây của trang trước trong DOM ở dạng ẩn (React Activity) để quay lại nhanh, lâu hơn
 * nhiều giây: khi đó dùng `shown()`.
 */
export async function one(l: Locator): Promise<Locator> {
  await expect(l.filter({ visible: true })).toHaveCount(1)
  await expect(l).toHaveCount(1)
  return l
}

/**
 * Bản đang hiện, sau một lần chuyển trang phía trình duyệt (vd. ghi sổ xong trang tự chuyển tới `?da-ghi-so=1`): Next giữ
 * trang trước ở dạng ẩn trong DOM (React Activity), nên đếm mọi bản là sai. Đây là chỗ duy nhất nên lọc theo hiển thị.
 */
export const shown = (l: Locator) => l.filter({ visible: true })
