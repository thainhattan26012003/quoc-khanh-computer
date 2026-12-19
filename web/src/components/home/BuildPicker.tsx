'use client'

import { ArrowRight, ImageSquare } from '@phosphor-icons/react/dist/ssr'
import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'

import { useOrigin } from '@/components/store/useOrigin'
import { ZaloButton } from '@/components/store/ZaloButton'
import type { PrebuiltPc } from '@/lib/data/content'
import { formatVnd } from '@/lib/domain/money'
import { buildZaloProductText } from '@/lib/domain/zaloText'

import styles from './BuildPicker.module.css'

/** What the picker needs of a prebuilt PC. It goes to the browser, so no sales count (pick the fields, never spread). */
export type BuildTier = Pick<PrebuiltPc, 'tier' | 'name' | 'slug' | 'image' | 'price' | 'parts'> & { soldCount?: never }

const COUNT_MS = 480
const SIZES = '(min-width: 1100px) 400px, 72vw'

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const easeOut = (k: number) => 1 - (1 - k) ** 3
const priceText = (v: number | null) => (v === null ? 'Liên hệ báo giá' : formatVnd(v))

/**
 * "Tổng cả bộ": counts from the amount on screen to the new one in 480ms, in whole thousands on the way, and lands on
 * the exact price. Jumps straight there when motion is reduced or either side is "Liên hệ báo giá".
 */
function useCountUp(initial: number | null) {
  const [shown, setShown] = useState(initial)
  const raf = useRef(0)
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const countTo = (to: number | null) => {
    cancelAnimationFrame(raf.current)
    const from = shown
    if (to === null || from === null || from === to || reducedMotion()) {
      setShown(to)
      return
    }
    const t0 = performance.now()
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0) / COUNT_MS))
      setShown(k < 1 ? Math.round((from + (to - from) * easeOut(k)) / 1000) * 1000 : to)
      if (k < 1) raf.current = requestAnimationFrame(step)
    }
    raf.current = requestAnimationFrame(step)
  }
  return [shown, countTo] as const
}

/**
 * Home "Build PC theo ngân sách" (effect 11): one option per price tier. Choosing one crossfades the case photo, lifts
 * in the part rows that differ from the previous choice one after another, and counts the total to the new price.
 */
export function BuildPicker({ tiers }: { tiers: BuildTier[] }) {
  const group = useId()
  const origin = useOrigin()
  const [sel, setSel] = useState(Math.min(2, tiers.length - 1))
  const [prev, setPrev] = useState<BuildTier | null>(null)
  const pc = tiers[sel]
  const [total, countTo] = useCountUp(pc?.price ?? null)
  if (!pc) return null

  const choose = (i: number) => {
    setPrev(pc)
    setSel(i)
    countTo(tiers[i].price)
  }

  return (
    <section id="home-prebuilt" className={styles.section} aria-labelledby="home-pc-h">
      <div className={styles.build}>
        <div className={styles.head}>
          <h2 id="home-pc-h" className={styles.h2}>
            Build PC theo ngân sách
          </h2>
          <p className={styles.lead}>Chọn mức tiền, xem linh kiện cửa hàng sẽ lắp. Gửi qua Zalo để chủ cửa hàng chỉnh theo nhu cầu.</p>
        </div>

        {/* Every tier's photo is stacked here; the chosen one shows. A tier without a photo shows the stage's icon. */}
        <div className={styles.stage}>
          <span className={styles.chip} data-build-name>
            {pc.name}
          </span>
          <span className={pc.image ? `${styles.floor} ${styles.on}` : styles.floor} aria-hidden="true" />
          <span className={styles.pic}>
            {tiers.map((t, i) => (t.image ? <Image key={t.slug} className={i === sel ? `${styles.img} ${styles.on}` : styles.img} src={t.image} alt="" fill sizes={SIZES} /> : null))}
          </span>
          <span className={pc.image ? styles.ph : `${styles.ph} ${styles.on}`} aria-hidden="true">
            <ImageSquare size={48} weight="light" />
          </span>
        </div>

        <div className={styles.controls}>
          <fieldset className={styles.budget}>
            <legend className="sr-only">Mức ngân sách</legend>
            {tiers.map((t, i) => (
              <label key={t.slug} className={styles.opt} data-testid="build-tier">
                <input type="radio" name={group} value={t.tier} checked={i === sel} onChange={() => choose(i)} />
                <span className={styles.face}>{t.tier} triệu</span>
              </label>
            ))}
          </fieldset>

          {pc.parts.length > 0 ? (
            <ul className={styles.parts} aria-label={`Linh kiện của ${pc.name}`}>
              {pc.parts.map((row, i) => {
                const changed = prev !== null && prev.parts.find((r) => r.label === row.label)?.value !== row.value
                return (
                  <li key={`${i}-${row.label}`}>
                    <span className={styles.label}>{row.label}</span>
                    {/* Keyed by value: a changed row mounts afresh, so its lift-in plays; an unchanged one stays put. */}
                    <span key={row.value} className={changed ? `${styles.val} ${styles.flip}` : styles.val} style={{ '--i': i } as CSSProperties}>
                      {row.value}
                    </span>
                  </li>
                )
              })}
            </ul>
          ) : null}
          <Link className={styles.detail} href={`/san-pham/${pc.slug}`}>
            Xem chi tiết cấu hình <ArrowRight size={16} aria-hidden="true" />
          </Link>

          <p className={styles.total}>
            <span>Tổng cả bộ, đã lắp</span>
            <b data-build-total>{priceText(total)}</b>
          </p>
          {/* The counting amount is not announced frame by frame; this says the result once per choice. */}
          <p className="sr-only" aria-live="polite">
            {prev ? `${pc.name}: ${priceText(pc.price)}` : ''}
          </p>

          <div className={styles.actions}>
            <ZaloButton variant="primary" label="Gửi cấu hình qua Zalo" text={buildZaloProductText({ name: pc.name, price: pc.price, url: `${origin}/san-pham/${pc.slug}` })} />
            <Link className={styles.more} href="/build-pc">
              Tự chọn từng linh kiện
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
