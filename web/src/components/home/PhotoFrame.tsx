import { ImageSquare } from '@phosphor-icons/react/dist/ssr'

import styles from './PhotoFrame.module.css'

/**
 * Neutral placeholder for a photo the shop has not supplied yet (listed in docs/assets-needed.md).
 * It keeps a fixed aspect ratio so swapping in the real photo moves nothing.
 */
export function PhotoFrame({ label, ratio = '4 / 3', className }: { label: string; ratio?: string; className?: string }) {
  return (
    <div className={`${styles.frame} ${className ?? ''}`} style={{ aspectRatio: ratio }} role="img" aria-label={`Chỗ để ảnh: ${label}`}>
      <ImageSquare size={36} weight="light" aria-hidden="true" />
      <span className={styles.label}>{label}</span>
    </div>
  )
}
