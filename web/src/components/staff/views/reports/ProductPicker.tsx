'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

import { Combobox, Notice, qty, Skeleton } from '@/components/staff/ui'
import type { ProductIndexItem } from '@/lib/staff/productIndex'

import styles from '../Reports.module.css'

type Item = Pick<ProductIndexItem, 'id' | 'sku' | 'name' | 'stockQty'>

/**
 * Chọn sản phẩm cho Thẻ kho: gõ SKU hoặc tên là ra (Combobox), Enter mở thẻ kho của mã đó. Danh mục lấy một lần từ
 * `GET /api/staff/products-index`. `hrefBase` là URL báo cáo giữ nguyên tab và kỳ đang xem; chọn mã thì thêm `product`.
 */
export function ProductPicker({ hrefBase }: { hrefBase: string }) {
  const router = useRouter()
  const [items, setItems] = useState<Item[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const ctl = new AbortController()
    fetch('/api/staff/products-index', { credentials: 'include', signal: ctl.signal })
      .then((r) =>
        r.ok
          ? (r.json() as Promise<{ items: ProductIndexItem[] }>)
          : Promise.reject(new Error(String(r.status))),
      )
      .then((d) =>
        setItems(d.items.map(({ id, sku, name, stockQty }) => ({ id, sku, name, stockQty }))),
      )
      .catch(() => {
        // Rời trang giữa chừng (abort) không phải lỗi.
        if (!ctl.signal.aborted) setFailed(true)
      })
    return () => ctl.abort()
  }, [])

  if (failed) {
    return (
      <Notice tone="danger">Không tải được danh mục sản phẩm. Tải lại trang để thử lại.</Notice>
    )
  }
  return (
    <div className={styles.pick}>
      {items ? (
        <Combobox
          items={items}
          keys={['sku', 'name']}
          toLabel={(p) => `${p.sku} ${p.name}`}
          render={(p) => (
            <span className={styles.option}>
              <span className={styles.mono}>{p.sku}</span>
              <span className={styles.optName}>{p.name}</span>
              <span className={styles.optStock}>tồn {qty(p.stockQty)}</span>
            </span>
          )}
          onPick={(p) =>
            router.push(`${hrefBase}${hrefBase.includes('?') ? '&' : '?'}product=${p.id}`)
          }
          placeholder="Gõ SKU hoặc tên sản phẩm…"
          label="Chọn sản phẩm xem thẻ kho"
        />
      ) : (
        <Skeleton rows={1} height={46} />
      )}
    </div>
  )
}
