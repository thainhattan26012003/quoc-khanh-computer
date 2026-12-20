import styles from './Skeleton.module.css'

/** Khung xương lấp lánh khi bảng hay báo cáo đang tải (H7). Trình đọc màn hình nghe "Đang tải…". */
export function Skeleton({ rows = 5, height = 16 }: { rows?: number; height?: number }) {
  const n = Math.max(1, Math.min(50, Math.floor(rows)))
  return (
    <div className={styles.wrap} role="status">
      <span className={styles.sr}>Đang tải…</span>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className={styles.bar} style={{ height, width: `${[100, 92, 96, 84, 88][i % 5]}%` }} aria-hidden="true" />
      ))}
    </div>
  )
}
