'use client'

import { FileXls } from '@phosphor-icons/react/dist/ssr'
import { useMemo, type RefObject } from 'react'

import { Button } from '@/components/staff/ui/Button'
import { Combobox } from '@/components/staff/ui/Combobox'
import { qty } from '@/components/staff/ui/fmt'
import type { ProductIndexItem } from '@/lib/staff/productIndex'

import styles from './VoucherEditor.module.css'

const KEYS = ['sku', 'name']

/**
 * Ô "Thêm sản phẩm" (gõ SKU hoặc tên, ↑ ↓ chọn, Enter thêm) và nút "Dán từ Excel".
 * Tiêu điểm được đặt từ ngoài qua `boxRef` (mở phiếu, F3, Enter ở ô cuối của dòng).
 */
export function AddLineBox({
  items,
  loading,
  failed,
  soldOf,
  boxRef,
  onPick,
  onPaste,
}: {
  items: ProductIndexItem[]
  loading: boolean
  failed: boolean
  /** Phiếu khách trả đã chọn đơn gốc: chỉ gợi ý mã trong đơn, kèm số đã bán. */
  soldOf: Map<number, number> | null
  boxRef: RefObject<HTMLDivElement | null>
  onPick: (p: ProductIndexItem) => void
  onPaste: () => void
}) {
  // Gõ đúng một SKU (không phân biệt hoa thường) rồi Enter: lấy đúng mã đó, không lấy mã gần giống xếp trên.
  const exact = useMemo(() => {
    const same = new Map(items.map((p) => [p.sku, p]))
    const folded = new Map<string, ProductIndexItem>()
    for (const p of items) if (!folded.has(p.sku.toLowerCase())) folded.set(p.sku.toLowerCase(), p)
    return (q: string) => same.get(q) ?? folded.get(q.toLowerCase())
  }, [items])

  return (
    <div className={styles.addrow}>
      <div className={styles.cbx} ref={boxRef}>
        <Combobox
          items={items}
          keys={KEYS}
          toLabel={(p) => `${p.sku} ${p.name}`}
          render={(p) => (
            <span className={styles.opt}>
              <span className={styles.mono}>{p.sku}</span>
              <span className={styles.nm}>{p.name}</span>
              <span className={styles.st}>{soldOf ? `Đã bán ${qty(soldOf.get(p.id) ?? 0)}` : `Tồn ${qty(p.stockQty)}`}</span>
            </span>
          )}
          onPick={onPick}
          exact={exact}
          placeholder={soldOf ? 'Thêm sản phẩm của đơn gốc: gõ SKU hoặc tên…' : 'Thêm sản phẩm: gõ SKU hoặc tên…'}
          label="Thêm sản phẩm"
        />
      </div>
      <Button icon={<FileXls />} onClick={onPaste} disabled={loading || failed}>
        Dán từ Excel
      </Button>
      {(loading || failed) && (
        <p className={styles.hint} role="status">
          {failed ? 'Không tải được danh mục sản phẩm. Tải lại trang để thử lại.' : 'Đang tải danh mục sản phẩm…'}
        </p>
      )}
    </div>
  )
}
