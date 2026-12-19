'use client'

import { ImageSquare, X } from '@phosphor-icons/react/dist/ssr'
import Image from 'next/image'
import { useEffect, useRef, useState, type PointerEvent } from 'react'

import styles from './Gallery.module.css'

// At rest the main photo asks for its shown size: it is the page's LCP image, and asking for the magnifier's size up
// front added about 1s of LCP on a heavy photo (measured on 4G with CPU ×4). The magnifier (1.9×) needs about twice
// the pixels (real photos are 1000px): the first mouse hover switches to that candidate, and the small one stays on
// screen until it has loaded.
const MAIN_SIZES = '(min-width: 1024px) 560px, 100vw'
const ZOOM_SIZES = '(min-width: 1024px) 1064px, 100vw'
// Resting this long on a thumbnail switches the photo; passing over it on the way elsewhere does not.
const HOVER_DELAY = 120
// Crossfade length, as in Gallery.module.css (.layer opacity): the old photo is dropped once it is over.
const FADE_MS = 160

type Layer = { i: number; gen: number }
/**
 * `gen` counts switches and keys the top photo, so every switch mounts a fresh <img> whose onLoad is sure to fire.
 * `prev` is the photo being replaced: it stays underneath, fully shown, until the new one has loaded; then the two fade
 * across each other and `prev` is dropped. `ready`: the top photo has loaded.
 */
type View = Layer & { prev: Layer | null; ready: boolean }

export function Gallery({ images, name }: { images: string[]; name: string }) {
  const [view, setView] = useState<View>({ i: 0, gen: 0, prev: null, ready: true })
  const [zoom, setZoom] = useState(false)
  // Set by the first mouse hover and kept: from then on the photos load at magnifier resolution.
  const [sharp, setSharp] = useState(false)
  const box = useRef<HTMLDialogElement>(null)
  const hover = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(hover.current), [])
  useEffect(() => {
    if (!view.prev || !view.ready) return
    const t = setTimeout(() => setView((v) => ({ ...v, prev: null })), FADE_MS)
    return () => clearTimeout(t)
  }, [view.prev, view.ready])

  if (images.length === 0) {
    return (
      <div className={styles.main}>
        <span className={styles.placeholder} role="img" aria-label="Chưa có ảnh sản phẩm">
          <ImageSquare size={64} weight="light" aria-hidden="true" />
        </span>
      </div>
    )
  }

  const src = (i: number) => images[Math.min(i, images.length - 1)]
  const show = (n: number) => {
    clearTimeout(hover.current)
    // While the top photo is still loading it is invisible: the one to keep underneath is the photo being shown, `prev`.
    setView((v) => (n === v.i ? v : { i: n, gen: v.gen + 1, prev: v.ready ? { i: v.i, gen: v.gen } : v.prev, ready: false }))
  }
  const loaded = () => setView((v) => (v.ready ? v : { ...v, ready: true }))
  // The zoom origin follows the pointer, through CSS variables so that moving the mouse never re-renders.
  const aim = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== 'mouse') return
    const r = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--zx', `${((e.clientX - r.left) / r.width) * 100}%`)
    e.currentTarget.style.setProperty('--zy', `${((e.clientY - r.top) / r.height) * 100}%`)
  }
  const layers = view.prev ? [view.prev, view] : [view]

  return (
    <div className={styles.gallery}>
      <button
        type="button"
        className={`${styles.main} ${styles.zoom} ${zoom ? styles.on : ''}`}
        onClick={() => box.current?.showModal()}
        onPointerEnter={(e) => {
          if (e.pointerType !== 'mouse') return
          aim(e)
          setZoom(true)
          setSharp(true)
        }}
        onPointerMove={aim}
        onPointerLeave={() => setZoom(false)}
        aria-label={`Phóng to ảnh ${name}`}
      >
        {layers.map((l) => {
          const top = l.gen === view.gen
          const shown = top ? view.ready : !view.ready
          return (
            <Image
              key={l.gen}
              className={`${styles.img} ${styles.layer} ${shown ? '' : styles.out}`}
              src={src(l.i)}
              alt={top ? name : ''}
              fill
              sizes={sharp ? ZOOM_SIZES : MAIN_SIZES}
              priority={l.gen === 0}
              onLoad={top ? loaded : undefined}
              onError={top ? loaded : undefined}
            />
          )
        })}
        <span className={styles.hint} aria-hidden="true">
          Rê chuột để phóng to
        </span>
      </button>
      {images.length > 1 ? (
        <ul className={styles.thumbs} aria-label="Ảnh sản phẩm">
          {images.map((s, n) => (
            <li key={s + n}>
              <button
                type="button"
                className={styles.thumb}
                aria-label={`Xem ảnh ${n + 1}`}
                aria-current={n === view.i}
                onPointerEnter={(e) => {
                  if (e.pointerType !== 'mouse') return
                  clearTimeout(hover.current)
                  hover.current = setTimeout(() => show(n), HOVER_DELAY)
                }}
                onPointerLeave={() => clearTimeout(hover.current)}
                onClick={() => show(n)}
              >
                <Image src={s} alt="" fill sizes="72px" className={styles.img} />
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
          <Image className={styles.img} src={src(view.i)} alt={name} fill sizes="100vw" />
        </div>
      </dialog>
    </div>
  )
}
