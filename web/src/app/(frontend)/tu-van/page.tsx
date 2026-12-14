import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'

import { PhotoFrame } from '@/components/home/PhotoFrame'
import styles from '@/components/store/Prose.module.css'
import { getPosts } from '@/lib/data/content'
import { formatDateVi } from '@/lib/domain/pages'

export const metadata: Metadata = {
  title: 'Góc tư vấn | Quốc Khánh Computer',
  description: 'Bài viết ngắn giúp chọn laptop, build PC và gear phù hợp ngân sách.',
  alternates: { canonical: '/tu-van' },
}

export default async function AdvicePage() {
  const posts = await getPosts()
  return (
    <div className={styles.wide}>
      <h1 className={styles.h1}>Góc tư vấn</h1>
      <p className={styles.lead}>Vài bài ngắn giúp chọn máy và linh kiện đúng nhu cầu.</p>
      {posts.length === 0 ? (
        <p className={styles.lead}>Bài tư vấn đang được viết.</p>
      ) : (
        <ul className={styles.list}>
          {posts.map((p) => (
            <li key={p.id} className={styles.card}>
              <div className={styles.cardPic}>
                {p.cover ? <Image className={styles.cardImg} src={p.cover} alt="" fill sizes="(min-width: 768px) 340px, 100vw" /> : <PhotoFrame label="Ảnh bài viết" ratio="16 / 9" />}
              </div>
              <h2 className={styles.cardTitle}>
                <Link className={styles.cardLink} href={`/tu-van/${p.slug}`}>
                  {p.title}
                </Link>
              </h2>
              {p.excerpt ? <p className={styles.meta}>{p.excerpt}</p> : null}
              <p className={styles.meta}>{formatDateVi(p.date)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
