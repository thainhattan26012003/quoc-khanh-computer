import styles from './ReportPage.module.css'

type Props = { tab: string; from: string; to: string; product?: number; group?: string }

/** Kỳ báo cáo: form GET thuần (không cần JS), giữ nguyên tab và sản phẩm đang xem. */
export function ReportFilters({ tab, from, to, product, group }: Props) {
  return (
    <form method="get" className={styles.filters}>
      <input type="hidden" name="tab" value={tab} />
      {product !== undefined && <input type="hidden" name="product" value={product} />}
      {group !== undefined && <input type="hidden" name="group" value={group} />}
      <label className={styles.field}>
        Từ ngày
        <input type="date" name="from" defaultValue={from} required />
      </label>
      <label className={styles.field}>
        Đến ngày
        <input type="date" name="to" defaultValue={to} required />
      </label>
      <button type="submit" className={styles.btn}>
        Xem
      </button>
    </form>
  )
}
