'use client'

import { X } from '@phosphor-icons/react/dist/ssr'
import { useEffect, useRef, useState } from 'react'

import { Combobox, qty } from '@/components/staff/ui'
import type { ProductIndexItem } from '@/lib/staff/productIndex'

import styles from '../LedgerList.module.css'

type Picked = { id: number; sku: string; name: string }

/**
 * Ô "Sản phẩm" trong thanh lọc của Sổ kho. Chưa chọn: ô gõ tìm (danh mục lấy từ `/api/staff/products-index`), chọn
 * một mã là gửi luôn form lọc. Đã chọn: thẻ "SKU Tên" kèm nút bỏ chọn, và `product` đi theo form như mọi ô lọc khác.
 */
export function LedgerProductFilter({ selected }: { selected: Picked | null }) {
  const [sel, setSel] = useState<Picked | null>(selected)
  const [items, setItems] = useState<ProductIndexItem[]>([])
  const [failed, setFailed] = useState(false)
  const [submit, setSubmit] = useState(0)
  const box = useRef<HTMLDivElement>(null)

  // Danh mục chỉ cần khi đang gõ tìm.
  useEffect(() => {
    if (sel || items.length) return
    let live = true
    fetch('/api/staff/products-index', { credentials: 'same-origin' })
      .then((r) => (r.ok ? (r.json() as Promise<{ items: ProductIndexItem[] }>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => live && setItems(d.items))
      .catch(() => live && setFailed(true))
    return () => {
      live = false
    }
  }, [sel, items.length])

  // Gửi form sau khi ô ẩn `product` đã đổi trên trang.
  useEffect(() => {
    if (submit) box.current?.closest('form')?.requestSubmit()
  }, [submit])

  return (
    <div className={styles.pickField} ref={box}>
      <span className={styles.pickLabel} aria-hidden="true">
        Sản phẩm
      </span>
      {sel ? (
        <div className={styles.chip}>
          <input type="hidden" name="product" value={sel.id} />
          <span className={styles.chipSku}>{sel.sku}</span>
          <span className={styles.chipName} title={sel.name}>
            {sel.name}
          </span>
          <button
            type="button"
            className={styles.chipClear}
            aria-label={`Bỏ lọc sản phẩm ${sel.sku}`}
            onClick={() => {
              setSel(null)
              setSubmit((n) => n + 1)
            }}
          >
            <X aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className={styles.pick}>
          <Combobox<ProductIndexItem>
            items={items}
            keys={['sku', 'name']}
            label="Sản phẩm"
            placeholder={failed ? 'Không tải được danh mục sản phẩm' : items.length ? 'Gõ SKU hoặc tên hàng' : 'Đang tải danh mục sản phẩm…'}
            toLabel={(p) => `${p.sku} ${p.name}`}
            render={(p) => (
              <span className={styles.option}>
                <span className={styles.chipSku}>{p.sku}</span>
                <span className={styles.optName}>{p.name}</span>
                <span className={styles.optStock}>Tồn {qty(p.stockQty)}</span>
              </span>
            )}
            onPick={(p) => {
              setSel({ id: p.id, sku: p.sku, name: p.name })
              setSubmit((n) => n + 1)
            }}
          />
        </div>
      )}
    </div>
  )
}
