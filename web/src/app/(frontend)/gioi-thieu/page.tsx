import { MapPin } from '@phosphor-icons/react/dist/ssr'
import type { Metadata } from 'next'
import Link from 'next/link'

import { PhotoFrame } from '@/components/home/PhotoFrame'
import styles from '@/components/store/Prose.module.css'
import { ZaloButton } from '@/components/store/ZaloButton'
import { getSettings } from '@/lib/data/settings'
import { mapsDirectionsUrl } from '@/lib/domain/pages'

export const metadata: Metadata = {
  title: 'Giới thiệu | Quốc Khánh Computer',
  description: 'Cửa hàng laptop, PC và linh kiện tại Đà Nẵng. Tư vấn trực tiếp, giao và lắp đặt tận nơi trong nội thành.',
  alternates: { canonical: '/gioi-thieu' },
}

export default async function AboutPage() {
  const s = await getSettings()
  const owner = s.ownerDisplayName
  const maps = mapsDirectionsUrl(s.address)
  return (
    <div className={styles.wide}>
      <h1 className={styles.h1}>Giới thiệu</h1>
      <p className={styles.lead}>Cửa hàng laptop, PC và linh kiện tại Đà Nẵng.</p>

      <div className={styles.frames}>
        <PhotoFrame label={owner ? `Ảnh ${owner}, chủ cửa hàng` : 'Ảnh chủ cửa hàng'} ratio="4 / 5" />
        <PhotoFrame label="Ảnh đội kỹ thuật viên" ratio="4 / 5" />
        <PhotoFrame label="Ảnh mặt tiền cửa hàng" ratio="4 / 5" />
      </div>

      <div className={styles.prose}>
        <h2>Chúng tôi làm gì</h2>
        <p>Bán laptop, PC dựng sẵn, linh kiện và gear. Chưa biết nên chọn gì thì xem Góc tư vấn hoặc nhắn Zalo cho cửa hàng.</p>
        <h2>Giao và lắp đặt tận nơi</h2>
        <p>Giao và lắp đặt tận nơi trong nội thành Đà Nẵng. Chi tiết xem ở <Link href="/chinh-sach/giao-hang">chính sách giao hàng</Link>.</p>
        <h2>Tư vấn qua Zalo</h2>
        <p>{owner ? `Bạn có thể nhắn thẳng cho ${owner} qua Zalo.` : 'Bạn có thể nhắn thẳng cho cửa hàng qua Zalo.'} Cần một cấu hình riêng thì dùng trang <Link href="/build-pc">Build PC</Link>.</p>
        {s.address || s.openingHours ? (
          <>
            <h2>Cửa hàng</h2>
            {s.address ? <p>Địa chỉ: {s.address}</p> : null}
            {s.openingHours ? <p>Giờ mở cửa: {s.openingHours}</p> : null}
          </>
        ) : null}
      </div>

      <div className={styles.actions}>
        <ZaloButton variant="primary" text={`${s.zaloGreeting}, em cần tư vấn.`} />
        {maps ? (
          <a className={styles.mapLink} href={maps} target="_blank" rel="noopener noreferrer">
            <MapPin size={20} aria-hidden="true" /> Chỉ đường
          </a>
        ) : null}
      </div>
    </div>
  )
}
