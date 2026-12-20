// Quy ước chung của /api/staff/* (kế hoạch mục 5.3): chưa đăng nhập 401, không cho trình duyệt hay proxy lưu
// (Cache-Control: no-store), id sai dạng 400, không tìm thấy 404 { error }.

/** JSON với Cache-Control: no-store. */
export const staffJson = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export const unauthorized = () => staffJson({ error: 'unauthorized' }, 401)

/** Thân tạm của endpoint chưa xây dựng (task sau thay bằng thân thật). */
export const notBuilt = () => staffJson({ error: 'Đang xây dựng' }, 501)

/** Id trên đường dẫn: 1–9 chữ số, ngoài ra null (trả 400). */
export function parseId(raw: unknown): number | null {
  return typeof raw === 'string' && /^\d{1,9}$/.test(raw) ? Number(raw) : null
}
