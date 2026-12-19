import Link from 'next/link'

import type { CategoryNode } from '@/lib/data/categories'

import styles from './Header.module.css'
import { HeaderCart, HeaderZalo, SearchButton } from './HeaderActions'
import { LogoMark } from './LogoMark'
import { MegaNav } from './MegaNav'
import { ScrollShadow } from './ScrollShadow'

export function Header({ tree }: { tree: CategoryNode[] }) {
  return (
    <header className={styles.header}>
      <ScrollShadow />
      <div className={styles.row} data-header-row>
        <Link href="/" className={styles.logo} aria-label="Quốc Khánh Computer, về trang chủ">
          <LogoMark className={styles.logoMark} />
          <span>
            <span>Quốc Khánh</span> <span className={styles.logoAccent}>Computer</span>
          </span>
        </Link>
        <div className={styles.searchSlot}>
          <SearchButton />
        </div>
        <div className={styles.zaloSlot}>
          <HeaderZalo />
        </div>
        <HeaderCart />
      </div>
      <div className={styles.navRow}>
        <MegaNav tree={tree} />
      </div>
    </header>
  )
}
