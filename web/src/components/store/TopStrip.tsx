import { Clock, Phone, Truck } from '@phosphor-icons/react/dist/ssr'

import styles from './TopStrip.module.css'

/** The most concrete facts first, above the sticky header: delivery area, opening hours, hotline. */
export function TopStrip({ openingHours, hotline }: { openingHours: string; hotline: string }) {
  const tel = hotline.replace(/[^\d+]/g, '')
  return (
    <div className={styles.strip}>
      <ul className={styles.row} aria-label="Thông tin cửa hàng">
        <li>
          <Truck size={16} aria-hidden="true" /> Giao và lắp đặt tận nơi trong nội thành Đà Nẵng
        </li>
        {openingHours ? (
          <li>
            <Clock size={16} aria-hidden="true" /> Mở cửa {openingHours}
          </li>
        ) : null}
        {tel ? (
          <li>
            <Phone size={16} aria-hidden="true" /> Hotline&nbsp;
            <a className={styles.tel} href={`tel:${tel}`}>
              {hotline}
            </a>
          </li>
        ) : null}
      </ul>
    </div>
  )
}
