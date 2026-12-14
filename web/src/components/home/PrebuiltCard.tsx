import { ImageSquare } from '@phosphor-icons/react/dist/ssr'
import Image from 'next/image'
import Link from 'next/link'

import type { PrebuiltPc } from '@/lib/data/content'
import { formatVnd } from '@/lib/domain/money'
import { splitSpecs } from '@/lib/domain/pages'

import styles from './PrebuiltCard.module.css'

export function PrebuiltCard({ pc }: { pc: PrebuiltPc }) {
  const specs = splitSpecs(pc.shortSpecs)
  return (
    <article className={styles.card} data-testid="prebuilt-card">
      <div className={styles.media}>
        {pc.image ? (
          <Image className={styles.img} src={pc.image} alt="" fill sizes="(min-width: 1024px) 280px, 50vw" />
        ) : (
          <span className={styles.ph} aria-hidden="true">
            <ImageSquare size={40} weight="light" />
          </span>
        )}
      </div>
      <div className={styles.body}>
        <p className={styles.tier}>Tầm {pc.tier} triệu</p>
        <h3 className={styles.name}>
          <Link className={styles.link} href={`/san-pham/${pc.slug}`}>
            {pc.name}
          </Link>
        </h3>
        {specs.length > 0 ? (
          <ul className={styles.specs}>
            {specs.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        ) : null}
        <p className={styles.price}>{pc.price === null ? 'Liên hệ báo giá' : formatVnd(pc.price)}</p>
      </div>
    </article>
  )
}
