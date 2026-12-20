/** Tham số URL của màn hình quản trị: thuần, dùng được ở server và trình duyệt. */

/** Ký tự điều khiển: NUL làm Postgres báo "invalid byte sequence" (ILIKE, so sánh chuỗi) → 500. */
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/g

/** Tham số URL: phần tử đầu nếu là mảng. */
export const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

export const stripControl = (s: string) => s.replace(CONTROL_CHARS, '')

/** Chữ từ URL: bỏ ký tự điều khiển và khoảng trắng hai đầu. Không phải chuỗi thì rỗng. */
export function cleanText(v: unknown): string {
  return typeof v === 'string' ? stripControl(v).trim() : ''
}

/**
 * searchParams của view thành `{ khóa: chuỗi }`: mảng lấy phần tử đầu, mọi giá trị bỏ ký tự điều khiển. Đây là lớp
 * chung (staffCtx) để không tham số nào mang NUL vào SQL; cắt khoảng trắng, độ dài và kiểm dạng vẫn là việc của bộ
 * đọc từng màn hình.
 */
export function normalizeSearchParams(
  sp: Record<string, string | string[] | undefined> | undefined,
): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {}
  for (const [k, v] of Object.entries(sp ?? {})) {
    const one = first(v)
    out[k] = one === undefined ? undefined : stripControl(one)
  }
  return out
}
