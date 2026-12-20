import Link from 'next/link'
import type { PayloadRequest } from 'payload'

import { Button } from '@/components/staff/ui/Button'
import { EmptyState } from '@/components/staff/ui/EmptyState'
import { Notice } from '@/components/staff/ui/Notice'
import { PageHeader } from '@/components/staff/ui/PageHeader'
import { VoucherTypeChip } from '@/components/staff/ui/VoucherTypeChip'
import { readVatRows, vatRateOn } from '@/lib/inventory/vat'
import { VOUCHER_TYPES, vnDay, type VoucherType } from '@/lib/inventory/voucherTypes'
import type { StaffCtx } from '@/lib/staff/view'
import { loadVoucherDoc } from '@/lib/staff/voucherDoc'

import { VoucherEditor } from './VoucherEditor'
import styles from './VoucherEditor.module.css'

const ID = /^\d{1,9}$/
const clean = (v: string | undefined) => (v ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim()

/** `type` lạ thì null (trang hỏi lại loại phiếu, không lỗi 500). */
export function parseVoucherType(raw: string | undefined): VoucherType | null {
  const v = clean(raw)
  return Object.hasOwn(VOUCHER_TYPES, v) ? (v as VoucherType) : null
}

/** `?products=1,2,3` (từ Tồn kho): chỉ nhận id 1–9 chữ số, bỏ trùng, tối đa 500 mã. */
export function parseProductIds(raw: string | undefined): number[] {
  const out: number[] = []
  for (const part of clean(raw).split(',')) {
    const p = part.trim()
    if (!ID.test(p) || Number(p) <= 0) continue
    const n = Number(p)
    if (!out.includes(n)) out.push(n)
    if (out.length >= 500) break
  }
  return out
}

const TYPE_HINT: Record<VoucherType, string> = {
  opening: 'số lượng và giá vốn lúc bắt đầu dùng kho',
  purchase: 'hàng về từ nhà cung cấp, có hóa đơn',
  purchase_return: 'trả lại hàng đã nhập cho nhà cung cấp',
  customer_return: 'khách trả lại hàng của một đơn',
  write_off: 'hàng hỏng, mất, không bán được',
  stocktake: 'đặt tồn theo số đếm thực tế',
}

/**
 * Thân màn hình phiếu kho (dưới Suspense của VoucherDocView): đọc phiếu và thuế suất mặc định rồi giao cho trình soạn.
 * Tham số lạ (id sai dạng, loại phiếu lạ, `products` bẩn) không bao giờ gây lỗi 500.
 */
export async function VoucherDocBody({ ctx, req }: { ctx: StaffCtx; req: PayloadRequest }) {
  const today = vnDay(ctx.now)
  const defaultVat = vatRateOn(await readVatRows(req), ctx.now)
  const last = ctx.segments[2] ?? ''

  if (last === 'moi') {
    const type = parseVoucherType(ctx.sp.type)
    if (!type) {
      return (
        <div className={styles.doc}>
          <PageHeader title="Tạo phiếu kho" crumbs={[{ label: 'Phiếu kho', href: '/admin/kho/phieu' }]} />
          {ctx.sp.type !== undefined && <Notice tone="warn">Loại phiếu không hợp lệ. Chọn một loại dưới đây.</Notice>}
          <section className={styles.panel} aria-label="Loại phiếu">
            <ul className={styles.history} style={{ padding: '8px 20px' }}>
              {(Object.keys(VOUCHER_TYPES) as VoucherType[]).map((t) => (
                <li key={t}>
                  <Link href={`/admin/kho/phieu/moi?type=${t}`} aria-label={`${VOUCHER_TYPES[t].label}: ${TYPE_HINT[t]}`}>
                    <VoucherTypeChip type={t} />
                  </Link>
                  <span className={styles.muted}>{TYPE_HINT[t]}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )
    }
    return <VoucherEditor key={`moi-${type}`} doc={null} type={type} today={today} defaultVat={defaultVat} prefillIds={parseProductIds(ctx.sp.products)} copied={false} justPosted={false} />
  }

  const doc = ID.test(last) && Number(last) > 0 ? await loadVoucherDoc(ctx.payload, Number(last)) : null
  if (!doc) {
    return (
      <div className={styles.doc}>
        <PageHeader title="Không tìm thấy phiếu" crumbs={[{ label: 'Phiếu kho', href: '/admin/kho/phieu' }]} />
        <EmptyState title="Phiếu này không có hoặc đã bị xóa" body="Kiểm tra lại số phiếu, hoặc mở danh sách phiếu kho để tìm." action={<Button href="/admin/kho/phieu">Về danh sách phiếu</Button>} />
      </div>
    )
  }
  return <VoucherEditor key={doc.id} doc={doc} type={doc.type} today={today} defaultVat={defaultVat} prefillIds={[]} copied={clean(ctx.sp.chep) === '1'} justPosted={clean(ctx.sp['da-ghi-so']) === '1'} />
}
