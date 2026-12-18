import Link from 'next/link'

import type { PolicyLink, PublicSettings } from '@/lib/data/settings'

import styles from './Footer.module.css'

const SUPPORT = [
  { href: '/tra-don', label: 'Tra cứu đơn hàng' },
  { href: '/build-pc', label: 'Build PC theo ngân sách' },
  { href: '/tu-van', label: 'Góc tư vấn' },
  { href: '/gioi-thieu', label: 'Giới thiệu cửa hàng' },
]

export function Footer({ settings, policies }: { settings: PublicSettings; policies: PolicyLink[] }) {
  const hotlineHref = settings.hotline.replace(/[^\d+]/g, '')
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <section className={styles.col} aria-labelledby="footer-company">
          <h2 id="footer-company" className={styles.title}>
            {settings.legalName || settings.brandName || 'Quốc Khánh Computer'}
          </h2>
          {settings.taxCode ? <p>MST: {settings.taxCode}</p> : null}
          {settings.address ? <p>{settings.address}</p> : null}
          {settings.hotline ? (
            <p>
              Hotline:{' '}
              <a className={styles.link} href={`tel:${hotlineHref}`}>
                {settings.hotline}
              </a>
            </p>
          ) : null}
          {settings.openingHours ? <p>Giờ mở cửa: {settings.openingHours}</p> : null}
          {settings.boCongThuongUrl ? (
            <a className={styles.badge} href={settings.boCongThuongUrl} target="_blank" rel="noopener noreferrer">
              Đã thông báo Bộ Công Thương
            </a>
          ) : null}
        </section>
        {policies.length > 0 ? (
          <nav className={styles.col} aria-label="Chính sách">
            <h2 className={styles.title}>Chính sách</h2>
            <ul className={styles.list}>
              {policies.map((p) => (
                <li key={p.slug}>
                  <Link className={styles.link} href={`/chinh-sach/${p.slug}`}>
                    {p.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        <nav className={styles.col} aria-label="Hỗ trợ">
          <h2 className={styles.title}>Hỗ trợ</h2>
          <ul className={styles.list}>
            {SUPPORT.map((l) => (
              <li key={l.href}>
                <Link className={styles.link} href={l.href}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  )
}
