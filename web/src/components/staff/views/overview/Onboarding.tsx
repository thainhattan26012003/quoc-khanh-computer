import { Check } from '@phosphor-icons/react/dist/ssr'

import { Button } from '@/components/staff/ui'
import type { Overview } from '@/lib/staff/overview'

import styles from '../Overview.module.css'

type Steps = NonNullable<Overview['onboarding']>

const STEPS: {
  key: keyof Steps
  title: string
  note?: string
  action: { label: string; href: string }
}[] = [
  {
    key: 'openingPosted',
    title: 'Nhập tồn đầu kỳ từ Excel',
    note: 'Số lượng và giá nhập của từng mã, tạo phiếu Tồn đầu kỳ.',
    action: { label: 'Nhập tồn đầu kỳ', href: '/admin/excel' },
  },
  {
    key: 'hasSupplier',
    title: 'Thêm nhà cung cấp',
    action: { label: 'Thêm nhà cung cấp', href: '/admin/collections/suppliers/create' },
  },
  {
    key: 'hasPurchase',
    title: 'Lập phiếu nhập mua đầu tiên',
    action: { label: 'Tạo phiếu nhập', href: '/admin/kho/phieu/moi?type=purchase' },
  },
  {
    key: 'hasStocktake',
    title: 'Kiểm kê lần đầu',
    action: { label: 'Tạo phiếu kiểm kê', href: '/admin/kho/phieu/moi?type=stocktake' },
  },
  {
    key: 'hasLock',
    title: 'Khóa sổ tháng đầu tiên',
    note: 'Sau khi khóa, phiếu trong tháng đó không sửa được nữa.',
    action: { label: 'Đặt ngày khóa sổ', href: '/admin/globals/site-settings' },
  },
]

/**
 * "Bắt đầu dùng kho": 5 bước, bước xong tự đánh dấu. Hiện thay cho biểu đồ khi chưa có phiếu tồn đầu kỳ đã ghi sổ.
 * Đây là trình tự thật nên được đánh số. Bước chưa xong đầu tiên là nút chính của màn hình.
 */
export function Onboarding({ steps }: { steps: Steps }) {
  const done = STEPS.filter((s) => steps[s.key]).length
  const next = STEPS.find((s) => !steps[s.key])?.key
  return (
    <section className={styles.panel} aria-labelledby="ov-onb-h">
      <div className={styles.panelHead}>
        <h2 id="ov-onb-h">Bắt đầu dùng kho</h2>
        <span className={styles.headNote}>
          {done} / {STEPS.length} bước
        </span>
      </div>
      <ol className={styles.onboard}>
        {STEPS.map((s, i) => {
          const ok = steps[s.key]
          return (
            <li key={s.key} className={ok ? styles.stepDone : undefined}>
              <span className={styles.stepNo} aria-hidden="true">
                {ok ? <Check weight="bold" /> : i + 1}
              </span>
              <span className={styles.stepText}>
                {s.title}
                {ok && <span className={styles.sr}> (đã xong)</span>}
                {s.note && !ok && <small>{s.note}</small>}
              </span>
              {!ok && (
                <Button href={s.action.href} variant={s.key === next ? 'primary' : 'secondary'}>
                  {s.action.label}
                </Button>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
