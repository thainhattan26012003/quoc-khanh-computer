import type { Endpoint, PayloadRequest } from 'payload'

import type { User } from '@/payload-types'

// Quy ước chung của /api/staff/* (kế hoạch mục 5.3): chưa đăng nhập 401, không cho trình duyệt hay proxy lưu
// (Cache-Control: no-store), id sai dạng 400, không tìm thấy 404 { error }, handler ném lỗi 500 { error }.

const NO_STORE = 'no-store'

/** JSON với Cache-Control: no-store. */
export const staffJson = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': NO_STORE } })

export const unauthorized = () => staffJson({ error: 'unauthorized' }, 401)

/** Không tìm thấy: 404 `{ error }`, câu tiếng Việt nói cái gì không có. */
export const notFound = (message: string) => staffJson({ error: message }, 404)

/** Kết quả quá lớn (ví dụ xuất Excel quá 20.000 dòng): 413 `{ error: 'too_large', message }`. */
export const tooLarge = (message: string) => staffJson({ error: 'too_large', message }, 413)

/** Thân tạm của endpoint chưa xây dựng (task sau thay bằng thân thật). */
export const notBuilt = () => staffJson({ error: 'Đang xây dựng' }, 501)

/** Id trên đường dẫn: 1–9 chữ số, ngoài ra null (trả 400). */
export function parseId(raw: unknown): number | null {
  return typeof raw === 'string' && /^\d{1,9}$/.test(raw) ? Number(raw) : null
}

/**
 * Khai báo một endpoint /api/staff/*. Mọi endpoint của quản trị phải đi qua đây: người chưa đăng nhập nhận 401 trước
 * khi `handler` chạy, và mọi phản hồi `handler` trả về (JSON, xlsx…) đều được đặt `Cache-Control: no-store`.
 * `handler` nhận `user` đã chắc chắn có.
 */
export function staffEndpoint({
  path,
  method,
  handler,
}: {
  path: `/staff/${string}`
  method: Endpoint['method']
  handler: (req: PayloadRequest, user: User) => Promise<Response> | Response
}): Endpoint {
  return {
    path,
    method,
    handler: async (req) => {
      if (!req.user || req.user.collection !== 'users') return unauthorized()
      let res: Response
      try {
        res = await handler(req, req.user as User)
      } catch (err) {
        // Lỗi không lường trước: vẫn no-store, không lộ chi tiết ra trình duyệt, ghi log để tra.
        if (req.payload?.logger) req.payload.logger.error({ err, path }, 'staff endpoint lỗi')
        else console.error(`staff endpoint ${path} lỗi`, err)
        return staffJson({ error: 'Lỗi máy chủ, thử lại sau.' }, 500)
      }
      try {
        res.headers.set('Cache-Control', NO_STORE)
        return res
      } catch {
        // Headers bất biến (ví dụ Response.redirect): chép sang phản hồi mới.
        const headers = new Headers(res.headers)
        headers.set('Cache-Control', NO_STORE)
        return new Response(res.body, { status: res.status, statusText: res.statusText, headers })
      }
    },
  }
}
