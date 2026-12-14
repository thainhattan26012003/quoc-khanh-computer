'use client'

import { MagnifyingGlass } from '@phosphor-icons/react/dist/ssr'

import { CartLink } from './CartLink'
import styles from './Header.module.css'
import { openSearch } from './searchEvent'
import { useStoreSettings } from './StoreSettings'
import { ZaloButton } from './ZaloButton'

export function SearchButton() {
  return (
    <button type="button" className={styles.search} data-search-trigger onClick={openSearch}>
      <MagnifyingGlass size={20} aria-hidden="true" />
      <span className={styles.searchText}>Tìm kiếm sản phẩm</span>
      <kbd className={styles.kbd} aria-hidden="true">
        /
      </kbd>
    </button>
  )
}

export function HeaderZalo() {
  const { zaloGreeting } = useStoreSettings()
  return <ZaloButton variant="primary" text={`${zaloGreeting || 'Chào cửa hàng'}, em cần tư vấn.`} />
}

export const HeaderCart = CartLink
