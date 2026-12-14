'use client'

import { ImageSquare, X } from '@phosphor-icons/react/dist/ssr'
import Image from 'next/image'
import { useRef, useState } from 'react'

import styles from './Gallery.module.css'

export function Gallery({ images, name }: { images: string[]; name: string }) {
  const [i, setI] = useState(0)
  const box = useRef<HTMLDialogElement>(null)
  const current = images[Math.min(i, images.length - 1)]

  if (images.length === 0) {
    return (
      <div className={styles.main}>
        <span className={styles.placeholder} role="img" aria-label="Chưa có ảnh sản phẩm">
          <ImageSquare size={64} weight="light" aria-hidden="true" />
        </span>
      </div>
    )
  }

  return (
    <div className={styles.gallery}>
      <button type="button" className={`${styles.main} ${styles.zoom}`} onClick={() => box.current?.showModal()} aria-label={`Phóng to ảnh ${name}`}>
        <Image className={styles.img} src={current} alt={name} fill sizes="(min-width: 1024px) 560px, 100vw" priority />
      </button>
      {images.length > 1 ? (
        <ul className={styles.thumbs} aria-label="Ảnh sản phẩm">
          {images.map((src, n) => (
            <li key={src + n}>
              <button type="button" className={styles.thumb} aria-label={`Xem ảnh ${n + 1}`} aria-current={n === i} onClick={() => setI(n)}>
                <Image src={src} alt="" fill sizes="72px" className={styles.img} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <dialog
        ref={box}
        className={styles.lightbox}
        aria-label={`Ảnh ${name}`}
        onClick={(e) => {
          if (e.target === e.currentTarget) box.current?.close()
        }}
      >
        <button type="button" className={styles.lbClose} onClick={() => box.current?.close()} aria-label="Đóng ảnh">
          <X size={24} aria-hidden="true" />
        </button>
        <div className={styles.lbFrame}>
          <Image className={styles.img} src={current} alt={name} fill sizes="100vw" />
        </div>
      </dialog>
    </div>
  )
}
