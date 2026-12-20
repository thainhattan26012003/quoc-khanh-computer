import type { Payload } from 'payload'

import { stripVietnamese } from '@/lib/domain/text'
import type { VoucherStatus, VoucherType } from '@/lib/inventory/voucherTypes'

import { stripControl } from './params'

/** Kết quả tìm toàn cục của bảng lệnh Ctrl+K (sản phẩm tìm tại trình duyệt từ products-index, không ở đây). */
export type StaffSearch = {
  vouchers: { id: number; code: string; type: VoucherType; status: VoucherStatus }[]
  orders: { id: number; code: string; customerName: string; status: string }[]
  suppliers: { id: number; name: string }[]
}

const MAX_LEN = 60
const PER_GROUP = 5

/** Chuỗi trông như số điện thoại (chữ số, dấu cách, chấm, gạch, ngoặc, +): tìm theo dãy chữ số. */
const PHONE_LIKE = /^[\d\s.+\-()]+$/

/** Dãy chữ số để so với số điện thoại đã chuẩn hóa (0xxxxxxxxx); "+84 912…" thành "0912…". */
function phoneDigits(q: string): string | null {
  if (!PHONE_LIKE.test(q)) return null
  let d = q.replace(/\D/g, '')
  if (d.startsWith('84') && d.length >= 11) d = `0${d.slice(2)}`
  return d.length >= 3 ? d : null
}

/** Thoát ký tự đặc biệt của ILIKE (Payload ghép `%giá trị%` nguyên văn): `%`, `_` và `\` được tìm đúng chữ. */
export const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`)

/**
 * Tìm phiếu kho (theo số phiếu), đơn hàng (theo mã đơn, số điện thoại, tên khách) và nhà cung cấp (theo tên, không cần
 * gõ dấu). `q` bỏ ký tự điều khiển, cắt 60 ký tự; dưới 2 ký tự thì rỗng. Mỗi nhóm tối đa 5, mới nhất trước.
 * Đọc với `overrideAccess`: chỉ gọi sau khi đã kiểm người dùng đăng nhập.
 */
export async function staffSearch(payload: Payload, q: string): Promise<StaffSearch> {
  const term = stripControl(q).slice(0, MAX_LEN).trim()
  if (term.length < 2) return { vouchers: [], orders: [], suppliers: [] }
  const phone = phoneDigits(term)
  const like = escapeLike(term)

  const [vouchers, orders, suppliers] = await Promise.all([
    payload.find({
      collection: 'inventory-vouchers',
      where: { code: { contains: like } },
      sort: '-createdAt',
      limit: PER_GROUP,
      depth: 0,
      overrideAccess: true,
      select: { code: true, type: true, status: true },
    }),
    payload.find({
      collection: 'orders',
      where: {
        or: [
          { code: { contains: like } },
          { customerName: { contains: like } },
          // Số lưu nguyên văn (đơn cũ, đơn nhập tay có dấu cách) khớp chữ gõ; số đã chuẩn hóa khớp dãy chữ số.
          { phone: { contains: like } },
          ...(phone ? [{ phone: { contains: phone } }] : []),
        ],
      },
      sort: '-createdAt',
      limit: PER_GROUP,
      depth: 0,
      overrideAccess: true,
      select: { code: true, customerName: true, status: true },
    }),
    // Nhà cung cấp chỉ vài chục: lấy hết tên rồi so ở đây để bỏ dấu ("tan hung" ra "Tấn Hưng").
    payload.find({
      collection: 'suppliers',
      sort: '-createdAt',
      pagination: false,
      depth: 0,
      overrideAccess: true,
      select: { name: true },
    }),
  ])

  const tokens = stripVietnamese(term).split(' ').filter(Boolean)
  return {
    vouchers: vouchers.docs.map((v) => ({
      id: v.id,
      code: v.code as string,
      type: v.type as VoucherType,
      status: v.status as VoucherStatus,
    })),
    orders: orders.docs.map((o) => ({
      id: o.id,
      code: o.code,
      customerName: o.customerName,
      status: o.status as string,
    })),
    suppliers: suppliers.docs
      .filter((s) => {
        const name = stripVietnamese(s.name ?? '')
        return tokens.every((t) => name.includes(t))
      })
      .slice(0, PER_GROUP)
      .map((s) => ({ id: s.id, name: s.name })),
  }
}
