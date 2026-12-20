import Link from 'next/link'
import type { ReactNode } from 'react'

import styles from './PageHeader.module.css'

/** Đầu trang: đường dẫn, tiêu đề (h1), mô tả, hành động bên phải. Trên điện thoại hành động xuống dòng dưới tiêu đề. */
export function PageHeader({ title, crumbs, description, actions }: { title: string; crumbs?: { label: string; href?: string }[]; description?: string; actions?: ReactNode }) {
  return (
    <header className={styles.head}>
      <div className={styles.titles}>
        {crumbs && crumbs.length > 0 && (
          <nav aria-label="Đường dẫn">
            <ol className={styles.crumbs}>
              {crumbs.map((c, i) => (
                <li key={`${i}-${c.label}`}>{c.href ? <Link href={c.href}>{c.label}</Link> : <span>{c.label}</span>}</li>
              ))}
            </ol>
          </nav>
        )}
        <h1 className={styles.title}>{title}</h1>
        {description && <p className={styles.desc}>{description}</p>}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </header>
  )
}
