import type { Metadata } from 'next'

import { PrebuiltCard } from '@/components/home/PrebuiltCard'
import { InquiryForm } from '@/components/store/InquiryForm'
import styles from '@/components/store/Prose.module.css'
import { getPrebuiltByTier } from '@/lib/data/content'

export const metadata: Metadata = {
  title: 'Build PC theo ngân sách | Quốc Khánh Computer',
  description: 'PC dựng sẵn theo mức ngân sách 10, 15, 20, 30 triệu. Gửi ngân sách và nhu cầu cho cửa hàng.',
  alternates: { canonical: '/build-pc' },
}

export default async function BuildPcPage() {
  const prebuilt = await getPrebuiltByTier()
  return (
    <div className={styles.wide}>
      <h1 className={styles.h1}>Build PC theo ngân sách</h1>
      <p className={styles.lead}>Xem các cấu hình dựng sẵn bên dưới, hoặc gửi ngân sách và nhu cầu cho cửa hàng.</p>

      {prebuilt.length > 0 ? (
        <section aria-labelledby="bp-pre-h">
          <h2 id="bp-pre-h" className={styles.h2}>
            PC dựng sẵn
          </h2>
          <ul className={styles.four}>
            {prebuilt.map((pc) => (
              <li key={pc.id}>
                <PrebuiltCard pc={pc} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="bp-form-h" className={styles.formBox}>
        <h2 id="bp-form-h" className={styles.h2}>
          Nhờ cửa hàng build theo ngân sách
        </h2>
        <InquiryForm type="build" />
      </section>
    </div>
  )
}
