import type { ReactNode } from 'react'

import styles from '../Overview.module.css'

export type HBar = { key: string | number; label: string; value: number; text: string }

/**
 * Khối thanh ngang (Bán chạy, Giá trị tồn theo danh mục): tên, số, thanh tỉ lệ với số lớn nhất. Thanh chỉ để nhìn;
 * tên và số là chữ thật nên trình đọc màn hình đọc đủ. Không có hoạt ảnh (số người dùng đang đọc).
 */
export function HBarList({
  id,
  title,
  note,
  items,
  empty,
}: {
  id: string
  title: string
  note?: string
  items: HBar[]
  empty: ReactNode
}) {
  const max = Math.max(0, ...items.map((i) => i.value))
  return (
    <section className={styles.panel} aria-labelledby={id}>
      <div className={styles.panelHead}>
        <h2 id={id}>{title}</h2>
        {note && <span className={styles.headNote}>{note}</span>}
      </div>
      <div className={styles.panelBody}>
        {items.length === 0 ? (
          <p className={styles.muted}>{empty}</p>
        ) : (
          <ul className={styles.hbars}>
            {items.map((i) => (
              <li key={i.key}>
                <span className={styles.hbarName} title={i.label}>
                  {i.label}
                </span>
                <span className={styles.hbarValue}>{i.text}</span>
                <span className={styles.track} aria-hidden="true">
                  <span
                    className={styles.fill}
                    style={{
                      width: `${max > 0 ? Math.max(0, (i.value / max) * 100).toFixed(1) : 0}%`,
                    }}
                  />
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
