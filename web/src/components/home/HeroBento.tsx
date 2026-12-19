import { ArrowRight, Tag } from '@phosphor-icons/react/dist/ssr'
import Image from 'next/image'
import Link from 'next/link'
import type { CSSProperties } from 'react'

import { Stage, type StageTint } from '@/components/store/Stage'
import { bentoLayout, isDeal, savingOf } from '@/lib/domain/effects'
import { formatVnd } from '@/lib/domain/money'
import type { CardProduct } from '@/lib/domain/types'

import styles from './HeroBento.module.css'
import { Spotlight } from './Spotlight'

export type BentoBuild = { fromPrice: number; image: string | null }
export type BentoGear = { name: string; href: string; image: string | null }
type Props = {
  /** Deal number 1; without deals, the best seller. */
  deal: CardProduct | null
  build: BentoBuild | null
  gear: BentoGear | null
}

const layoutOf = ({ deal, build, gear }: Props) => bentoLayout({ deal: deal !== null, build: build !== null, gear: gear !== null })

/** False when fewer than two tiles have data: page.tsx then keeps its photo frame. */
export const bentoShows = (props: Props): boolean => layoutOf(props) !== null

const tileStyle = (tint: StageTint, i: number) => ({ '--tint': `var(--c-tint-${tint})`, '--i': i }) as CSSProperties

/**
 * A product shot (white background) straight on the tile with a floor shadow (the mock's stage, effect 2): `multiply`
 * blends the white into the tile colour and the spotlight behind. The shared Stage would not do here: it paints its
 * own white-to-grey gradient, which is what `multiply` would blend into. The gear tile does use it, on purpose (below).
 */
function Pic({ src, sizes, lcp = false }: { src: string; sizes: string; lcp?: boolean }) {
  return (
    <>
      <span className={styles.floor} aria-hidden="true" />
      <span className={styles.pic}>
        <Image className={styles.img} src={src} alt="" fill sizes={sizes} preload={lcp} fetchPriority={lcp ? 'high' : undefined} />
      </span>
    </>
  )
}

/**
 * The hero's right side: one tall tile (this week's best deal) and up to two small ones (Build PC, gear). Each tile
 * rises in once on load, 80ms apart, and a white spotlight follows the mouse across it. A tile without a picture keeps
 * its colour and text.
 */
export function HeroBento({ deal, build, gear }: Props) {
  const layout = layoutOf({ deal, build, gear })
  if (!layout) return null
  let i = 0

  return (
    <Spotlight className={`${styles.bento} ${styles[layout]}`}>
      {deal ? <DealTile p={deal} i={i++} /> : null}
      {build ? (
        <Link className={`${styles.tile} ${styles.small}`} href="#home-prebuilt" data-tile data-enter style={tileStyle(1, i++)}>
          {build.image ? <Pic src={build.image} sizes="190px" /> : null}
          <span className={styles.title}>Build PC theo ngân sách</span>
          <span className={styles.note}>Từ {formatVnd(build.fromPrice)}, đã lắp sẵn.</span>
          <span className={styles.go}>
            Chọn mức tiền <ArrowRight size={16} aria-hidden="true" />
          </span>
        </Link>
      ) : null}
      {gear ? (
        <Link className={`${styles.tile} ${styles.small} stageLiftOnHover`} href={gear.href} data-tile data-enter style={tileStyle(2, i++)}>
          {/* The accent cover may be shot on a dark backdrop: framed in the light Stage, it reads as a picture, not a dark block. */}
          {gear.image ? <Stage className={styles.frame} src={gear.image} alt="" sizes="128px" /> : null}
          <span className={styles.title}>{gear.name}</span>
          <span className={styles.go}>
            Xem {gear.name} <ArrowRight size={16} aria-hidden="true" />
          </span>
        </Link>
      ) : null}
    </Spotlight>
  )
}

function DealTile({ p, i }: { p: CardProduct; i: number }) {
  // Only a real deal points at the deals section; the best-seller stand-in goes to its own page.
  const onDeal = isDeal(p)
  const saving = savingOf(p)
  return (
    <Link
      className={`${styles.tile} ${styles.big}`}
      href={onDeal ? '#home-deals' : `/san-pham/${p.slug}`}
      data-tile
      data-enter
      style={tileStyle(3, i)}
    >
      {/* Likely the page's LCP element: preloaded at high priority, and its tile never starts transparent. */}
      {p.image ? <Pic src={p.image} sizes="(max-width: 560px) 180px, 260px" lcp /> : null}
      <span className={styles.chip}>
        <Tag size={15} aria-hidden="true" />
        {onDeal ? 'Giá tốt tuần này' : 'Bán chạy'}
      </span>
      <span className={styles.title}>{p.name}</span>
      {p.shortSpecs ? <span className={styles.specs}>{p.shortSpecs}</span> : null}
      <span className={styles.price}>
        {p.price === null ? (
          <span className={styles.contact}>Liên hệ báo giá</span>
        ) : (
          <>
            <span className={saving > 0 ? styles.sale : undefined}>{formatVnd(p.price)}</span>
            {saving > 0 ? <s>{formatVnd(p.compareAtPrice as number)}</s> : null}
          </>
        )}
      </span>
      <span className={styles.go}>
        {onDeal ? 'Xem các deal' : 'Xem sản phẩm'} <ArrowRight size={16} aria-hidden="true" />
      </span>
    </Link>
  )
}
