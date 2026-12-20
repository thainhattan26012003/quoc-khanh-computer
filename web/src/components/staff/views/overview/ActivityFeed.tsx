import Link from 'next/link'

import { dmyHm } from '@/components/staff/ui'
import { vnDay } from '@/lib/inventory/voucherTypes'
import type { Overview } from '@/lib/staff/overview'

import styles from '../Overview.module.css'

const DAY_MS = 86400_000

/** Giờ nếu là hôm nay, "Hôm qua", rồi ngày/tháng (thêm năm nếu khác năm). Giờ Việt Nam. */
function when(at: string, now: Date): string {
  const day = vnDay(at)
  const today = vnDay(now)
  const full = dmyHm(at) // dd/MM/yyyy HH:mm
  if (day === today) return full.slice(11)
  if (day === vnDay(new Date(now.getTime() - DAY_MS))) return 'Hôm qua'
  return day.slice(0, 4) === today.slice(0, 4) ? full.slice(0, 5) : full.slice(0, 10)
}

/** Câu có mã chứng từ thì mã là liên kết; câu không có mã (phiếu nháp chưa số) thì cả câu là liên kết. */
function Sentence({ text, code, href }: { text: string; code: string; href: string }) {
  const i = code ? text.indexOf(code) : -1
  if (i < 0) return <Link href={href}>{text}</Link>
  return (
    <>
      {text.slice(0, i)}
      <Link href={href} className={styles.code}>
        {code}
      </Link>
      {text.slice(i + code.length)}
    </>
  )
}

/** Khối "Vừa xảy ra": 10 việc gần nhất, giờ, ai làm. */
export function ActivityFeed({ items, now }: { items: Overview['activity']; now: Date }) {
  return (
    <section className={styles.panel} aria-labelledby="ov-feed-h">
      <div className={styles.panelHead}>
        <h2 id="ov-feed-h">Vừa xảy ra</h2>
      </div>
      <div className={styles.panelBody}>
        {items.length === 0 ? (
          <p className={styles.muted}>Chưa có đơn hay phiếu nào.</p>
        ) : (
          <ul className={styles.feed}>
            {items.map((a, i) => (
              <li key={`${a.kind}-${a.href}-${a.at}-${i}`}>
                <time dateTime={a.at} title={dmyHm(a.at)}>
                  {when(a.at, now)}
                </time>
                <div>
                  <Sentence text={a.text} code={a.code} href={a.href} />
                  {a.who && <div className={styles.who}>{a.who}</div>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
