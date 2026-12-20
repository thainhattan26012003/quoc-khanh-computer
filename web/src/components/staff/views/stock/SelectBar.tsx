'use client'

import { useCallback, useSyncExternalStore } from 'react'

import { Button } from '@/components/staff/ui/Button'
import styles from '../StockList.module.css'

/** Ô chọn của một hàng: `<input type="checkbox" data-stock-pick value={id}>` do server dựng (StockList.tsx). */
const PICK = 'input[data-stock-pick]'

const picks = (root: ParentNode | null) => (root ? [...root.querySelectorAll<HTMLInputElement>(PICK)] : [])

/**
 * Thanh nổi ở đáy khi đã chọn mã trong bảng Tồn kho: "Đã chọn 3 mã" + Tạo phiếu nhập / Tạo phiếu kiểm kê / Bỏ chọn.
 * Ô chọn là input do server dựng trong `#{tableId}`: thanh coi chúng là kho trạng thái bên ngoài React (nghe sự kiện
 * `change` của cả khung), nên bảng không phải dựng lại ở trình duyệt và ô trình duyệt giữ lại khi quay lại trang vẫn
 * được tính. Chọn chỉ trong trang đang xem: view đặt `key` theo URL để đổi trang là bỏ chọn.
 */
export function SelectBar({ tableId, count }: { tableId: string; count: number }) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const root = document.getElementById(tableId)
      root?.addEventListener('change', onChange)
      return () => root?.removeEventListener('change', onChange)
    },
    [tableId],
  )
  // Ảnh chụp là chuỗi id ngăn bằng dấu phẩy: so sánh bằng giá trị, không dựng lại khi không đổi.
  const list = useSyncExternalStore(
    subscribe,
    () =>
      picks(document.getElementById(tableId))
        .filter((i) => i.checked)
        .map((i) => i.value)
        .join(','),
    () => '',
  )

  const setAll = (checked: boolean) => {
    const root = document.getElementById(tableId)
    for (const i of picks(root)) i.checked = checked
    // Đổi `checked` bằng code không phát `change`: báo cho kho biết.
    root?.dispatchEvent(new Event('change'))
  }

  const n = list ? list.split(',').length : 0
  return (
    <div className={[styles.selbar, n ? '' : styles.selbarHidden].filter(Boolean).join(' ')} role="region" aria-label="Thao tác với mã đã chọn" inert={n === 0}>
      {/* Điện thoại: hàng trên là số đã chọn + nút phụ, hàng dưới hai nút lập phiếu. Màn rộng: một hàng như bản mẫu. */}
      <div className={styles.selHead}>
        <span className={styles.selCount} aria-live="polite">
          Đã chọn {n} mã
        </span>
        <span className={styles.selMinor}>
          {n < count && (
            <Button variant="ghost" onClick={() => setAll(true)}>
              Chọn cả trang
            </Button>
          )}
          <Button variant="ghost" onClick={() => setAll(false)}>
            Bỏ chọn
          </Button>
        </span>
      </div>
      <div className={styles.selActions}>
        <Button variant="primary" href={`/admin/kho/phieu/moi?type=purchase&products=${list}`}>
          Tạo phiếu nhập
        </Button>
        <Button href={`/admin/kho/phieu/moi?type=stocktake&products=${list}`}>Tạo phiếu kiểm kê</Button>
      </div>
    </div>
  )
}
