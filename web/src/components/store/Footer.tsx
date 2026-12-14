import Link from 'next/link'

import type { PolicyLink, PublicSettings } from '@/lib/data/settings'

import styles from './Footer.module.css'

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
        {settings.boCongThuongUrl ? (
          <div className={styles.col}>
            <h2 className={styles.title}>Xác nhận</h2>
            <a className={styles.badge} href={settings.boCongThuongUrl} target="_blank" rel="noopener noreferrer">
              Đã thông báo Bộ Công Thương
            </a>
          </div>
        ) : null}
      </div>
    </footer>
  )
}
