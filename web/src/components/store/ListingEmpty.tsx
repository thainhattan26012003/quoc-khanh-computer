'use client'

import { useListingNav } from './ListingNav'
import styles from './ListingShell.module.css'
import { ZaloButton } from './ZaloButton'

export function ListingEmpty({ categoryName, filtered }: { categoryName: string; filtered: boolean }) {
  const nav = useListingNav()
  return (
    <div className={styles.empty}>
      <p className={styles.emptyTitle}>Không có sản phẩm phù hợp</p>
      <p className={styles.emptyHint}>
        {filtered ? 'Thử bỏ bớt bộ lọc, hoặc hỏi cửa hàng để được tư vấn.' : `Danh mục ${categoryName} chưa có sản phẩm. Hỏi cửa hàng để được tư vấn.`}
      </p>
      <div className={styles.emptyActions}>
        {filtered ? (
          <button type="button" className={styles.emptyBtn} onClick={nav.clearAll}>
            Xóa bớt bộ lọc
          </button>
        ) : null}
        <ZaloButton variant={filtered ? 'secondary' : 'primary'} text={`Mình đang tìm sản phẩm trong danh mục ${categoryName}, cần tư vấn.`} />
      </div>
    </div>
  )
}
