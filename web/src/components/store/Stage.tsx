import { ImageSquare } from '@phosphor-icons/react/dist/ssr'
import Image from 'next/image'
import type { CSSProperties, ReactNode } from 'react'

import styles from './Stage.module.css'

export type StageTint = 1 | 2 | 3 | 4 | 5 | 6

type StageProps = {
  src?: string | null
  alt: string
  sizes: string
  priority?: boolean
  /** 1..6 chọn --c-tint-N; bỏ trống thì dùng --c-stage. */
  tint?: StageTint
  className?: string
  /** Phủ trên ảnh (nhãn, chip). Nhận sự kiện chuột nếu phần tử con tự bật pointer-events. */
  children?: ReactNode
}

/**
 * Khung sân khấu cho ảnh sản phẩm: nền tâm trắng, ảnh nằm trong ô vuông, bóng sàn bên dưới.
 * Nhấc ảnh khi rê chuột: thêm class `stageLiftOnHover` vào thẻ cha (hoặc `stageLift` để nhấc ngay).
 */
export function Stage({ src, alt, sizes, priority = false, tint, className, children }: StageProps) {
  const style = tint ? ({ '--stage-edge': `var(--c-tint-${tint})` } as CSSProperties) : undefined
  return (
    <div className={className ? `${styles.stage} ${className}` : styles.stage} style={style}>
      <div className={styles.obj}>
        {src ? (
          <>
            <span className={styles.floor} aria-hidden="true" />
            <Image className={styles.img} src={src} alt={alt} fill sizes={sizes} priority={priority} />
          </>
        ) : (
          <span className={styles.placeholder} aria-hidden="true">
            <ImageSquare size={40} weight="light" />
          </span>
        )}
      </div>
      {children ? <div className={styles.overlay}>{children}</div> : null}
    </div>
  )
}
