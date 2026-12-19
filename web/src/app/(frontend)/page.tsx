import { ArrowRight, ChatCircleDots, MapPin, CreditCard, Truck, ImageSquare } from '@phosphor-icons/react/dist/ssr'
import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import type { CSSProperties } from 'react'

import { BuildPicker } from '@/components/home/BuildPicker'
import { DealGrid } from '@/components/home/DealGrid'
import { FeaturedTabs } from '@/components/home/FeaturedTabs'
import { GamingMoment } from '@/components/home/GamingMoment'
import { HeroBento, bentoShows } from '@/components/home/HeroBento'
import { HeroSearch } from '@/components/home/HeroSearch'
import { PhotoFrame } from '@/components/home/PhotoFrame'
import { RecentlyViewed } from '@/components/home/RecentlyViewed'
import { ProductCard } from '@/components/store/ProductCard'
import { Stage } from '@/components/store/Stage'
import { ZaloButton } from '@/components/store/ZaloButton'
import { categoryHref } from '@/lib/categoryPath'
import { getCategoryTree, type CategoryNode } from '@/lib/data/categories'
import { getBrandCounts, getCategoryCounts, getCategoryCovers, getDeals, getGamingProducts, getHomeFeatured, getPosts, getPrebuiltByTier } from '@/lib/data/content'
import { getSettings } from '@/lib/data/settings'
import { cheapestBuild } from '@/lib/domain/effects'
import { formatDateVi, mapsDirectionsUrl } from '@/lib/domain/pages'
import { toCard } from '@/lib/domain/types'

import styles from './page.module.css'

export const metadata: Metadata = {
  title: 'Quốc Khánh Computer | Laptop, PC và linh kiện tại Đà Nẵng',
  description: 'Laptop, PC và linh kiện, giao và lắp đặt tận nơi trong nội thành Đà Nẵng. Tư vấn trực tiếp qua Zalo.',
  alternates: { canonical: '/' },
}

const accentIds = (nodes: CategoryNode[]): string[] => nodes.flatMap((n) => (n.theme === 'accent' ? [n.id, ...accentIds(n.children)] : accentIds(n.children)))
const subtreeIds = (n: CategoryNode): string[] => [n.id, ...n.children.flatMap(subtreeIds)]
const firstAccent = (nodes: CategoryNode[]): CategoryNode | undefined => {
  for (const n of nodes) {
    const hit = n.theme === 'accent' ? n : firstAccent(n.children)
    if (hit) return hit
  }
}

export default async function HomePage() {
  const [settings, tree, featured, prebuilt, posts, deals, brands] = await Promise.all([
    getSettings(),
    getCategoryTree(),
    getHomeFeatured(),
    getPrebuiltByTier(),
    getPosts(3),
    getDeals(),
    getBrandCounts(),
  ])
  const tops = tree.slice(0, 6)
  const accentTop = tree.find((n) => n.theme === 'accent') ?? firstAccent(tree)
  const groups = tops.map((n) => ({ id: n.id, ids: subtreeIds(n) }))
  const accent = new Set(accentIds(tree))
  // Covers come in two kinds. A tile's own light categories give a plain cover (product shot, blended into the tile
  // colour). Accent (gaming) products are often shot on a dark backdrop, so their covers, keyed `accent:<id>`, are only
  // ever shown in a light frame: the gear tile, the gaming band, and a category tile with no light cover of its own.
  const coverGroups = [
    ...tops.map((n) => ({ id: n.id, ids: subtreeIds(n).filter((id) => !accent.has(id)) })),
    ...[...new Set([...tops, ...(accentTop ? [accentTop] : [])])].map((n) => ({ id: `accent:${n.id}`, ids: subtreeIds(n).filter((id) => accent.has(id)) })),
  ].filter((g) => g.ids.length > 0)
  const [gaming, covers, counts] = await Promise.all([getGamingProducts([...accent]), getCategoryCovers(coverGroups), getCategoryCounts(groups)])
  const maps = mapsDirectionsUrl(settings.address)
  const greeting = settings.zaloGreeting
  const heroFact = [settings.address && `Cửa hàng tại ${settings.address}`, settings.openingHours && `Mở cửa ${settings.openingHours}`].filter(Boolean).join(' · ')
  const dealCards = deals.map(toCard)
  const topSeller = featured.best[0]
  const gearPic = accentTop ? (covers[`accent:${accentTop.id}`] ?? null) : null
  const bento = {
    deal: dealCards[0] ?? (topSeller ? toCard(topSeller) : null),
    build: cheapestBuild(prebuilt),
    gear: accentTop ? { name: accentTop.name, href: categoryHref(accentTop, tree), image: gearPic } : null,
  }
  // The picker runs in the browser: only the fields it shows, no sales count.
  const buildTiers = prebuilt.map(({ tier, name, slug, image, price, parts }) => ({ tier, name, slug, image, price, parts }))

  return (
    <div className={styles.home}>
      <section id="home-hero" className={styles.hero} aria-labelledby="home-h1">
        <div className={`${styles.heroText} ${styles.enter}`}>
          <h1 id="home-h1" className={styles.h1}>
            Laptop, PC và linh kiện, giao và lắp đặt tận nơi trong nội thành Đà Nẵng
          </h1>
          <p className={styles.fact}>{heroFact || 'Tư vấn và nhận đặt hàng trực tiếp qua Zalo.'}</p>
          <HeroSearch />
          <div className={styles.heroActions}>
            <ZaloButton variant="secondary" text={`${greeting}, em cần tư vấn.`} />
          </div>
        </div>
        {bentoShows(bento) ? (
          <HeroBento {...bento} />
        ) : (
          <div className={`${styles.heroPic} ${styles.enter}`}>
            <PhotoFrame label="Ảnh quầy cửa hàng / bàn lắp ráp" ratio="4 / 3" />
          </div>
        )}
      </section>

      <section id="home-categories" className={styles.section} aria-labelledby="home-cats-h">
        <h2 id="home-cats-h" className={styles.h2}>
          Danh mục sản phẩm
        </h2>
        <ul className={styles.cats}>
          {tops.map((c, i) => {
            // The category's own image or a light cover blends into the tile; an accent cover only appears framed.
            const pic = c.image ?? covers[c.id]
            const framed = pic ? null : covers[`accent:${c.id}`]
            return (
              <li key={c.id}>
                <Link
                  className={framed ? `${styles.cat} stageLiftOnHover` : styles.cat}
                  href={categoryHref(c, tree)}
                  style={{ '--tint': `var(--c-tint-${(i % 6) + 1})` } as CSSProperties}
                >
                  {framed ? (
                    <Stage className={styles.catFrame} src={framed} alt="" sizes="(min-width: 1100px) 120px, 22vw" />
                  ) : (
                    <span className={styles.catPic}>
                      {pic ? (
                        <Image className={styles.catImg} src={pic} alt="" fill sizes="(min-width: 1100px) 140px, 25vw" />
                      ) : (
                        <span className={styles.catPh} aria-hidden="true">
                          <ImageSquare size={40} weight="light" />
                        </span>
                      )}
                    </span>
                  )}
                  <span className={styles.catName}>
                    {c.name}
                    <ArrowRight size={16} aria-hidden="true" />
                  </span>
                  <span className={styles.catCount}>{counts[c.id] ?? 0} sản phẩm</span>
                </Link>
              </li>
            )
          })}
        </ul>
      </section>

      <DealGrid deals={dealCards} />

      <section id="home-featured" className={styles.section} aria-labelledby="home-feat-h">
        <h2 id="home-feat-h" className={styles.h2}>
          Sản phẩm nổi bật
        </h2>
        <FeaturedTabs best={featured.best.map(toCard)} fresh={featured.fresh.map(toCard)} />
      </section>

      {buildTiers.length > 0 ? <BuildPicker tiers={buildTiers} /> : null}

      {gaming.length > 0 ? (
        <div className={styles.sectionPlain}>
          <GamingMoment labelledBy="home-gaming-h">
            <div className={styles.gamingText}>
              <h2 id="home-gaming-h" className={styles.h2}>
                Gaming và gear
              </h2>
              <p className={styles.gamingLead}>PC gaming và gear cho game thủ. Cần cấu hình riêng thì nhắn cửa hàng.</p>
              {accentTop ? (
                <Link className={styles.cta} href={categoryHref(accentTop, tree)}>
                  Xem tất cả {accentTop.name} <ArrowRight size={18} aria-hidden="true" />
                </Link>
              ) : null}
            </div>
            {gearPic ? (
              <div className={styles.gamingArt}>
                <Stage className={styles.gamingStage} src={gearPic} alt="" sizes="(min-width: 1100px) 280px, 210px" />
              </div>
            ) : null}
            <ul className={`${styles.four} ${styles.gamingCards}`}>
              {gaming.map((p, i) => (
                <li key={p.id} data-rise style={{ '--i': i } as CSSProperties}>
                  <ProductCard p={toCard(p)} />
                </li>
              ))}
            </ul>
          </GamingMoment>
        </div>
      ) : (
        <section id="home-gaming" className={styles.section} aria-labelledby="home-gaming-h">
          <h2 id="home-gaming-h" className={styles.h2}>
            Gaming và gear
          </h2>
        </section>
      )}

      {brands.length > 0 ? (
        <section id="home-brands" className={styles.section} aria-labelledby="home-brands-h">
          <h2 id="home-brands-h" className={styles.h2}>
            Mua theo hãng
          </h2>
          <ul className={styles.brands}>
            {brands.map((b) => (
              <li key={b.slug}>
                <Link className={styles.brand} href={`/tim-kiem?q=${encodeURIComponent(b.name)}`}>
                  <span className={styles.brandName}>{b.name}</span>
                  <span className={styles.brandCount}>
                    {b.count} sản phẩm
                    <ArrowRight size={16} aria-hidden="true" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <RecentlyViewed />

      <section id="home-people" className={styles.section} aria-labelledby="home-people-h">
        <h2 id="home-people-h" className={styles.h2}>
          Người bán và dịch vụ
        </h2>
        <div className={styles.people}>
          <div className={styles.frames}>
            <PhotoFrame label={settings.ownerDisplayName ? `Ảnh ${settings.ownerDisplayName}, chủ cửa hàng` : 'Ảnh chủ cửa hàng'} ratio="4 / 5" />
            <PhotoFrame label="Ảnh đội kỹ thuật viên" ratio="4 / 5" />
          </div>
          <div>
            <ul className={styles.commit}>
              <li>
                <Truck size={28} aria-hidden="true" />
                <div>
                  <h3>Giao và lắp đặt tận nơi trong nội thành Đà Nẵng</h3>
                  <p>Áp dụng cho khu vực nội thành.</p>
                </div>
              </li>
              <li>
                <ChatCircleDots size={28} aria-hidden="true" />
                <div>
                  <h3>Tư vấn trực tiếp qua Zalo</h3>
                  <p>Nhắn Zalo để hỏi về sản phẩm.</p>
                </div>
              </li>
              <li>
                <CreditCard size={28} aria-hidden="true" />
                <div>
                  <h3>Thanh toán khi nhận hàng hoặc chuyển khoản</h3>
                  <p>Chọn hình thức khi đặt hàng.</p>
                </div>
              </li>
            </ul>
            <ZaloButton variant="primary" text={`${greeting}, em cần tư vấn.`} />
          </div>
        </div>
      </section>

      <section id="home-store" className={styles.section} aria-labelledby="home-store-h">
        <h2 id="home-store-h" className={styles.h2}>
          Cửa hàng
        </h2>
        <div className={styles.store}>
          <PhotoFrame label="Ảnh mặt tiền cửa hàng" ratio="16 / 9" />
          <dl className={styles.facts}>
            {settings.address ? (
              <>
                <dt>Địa chỉ</dt>
                <dd>{settings.address}</dd>
              </>
            ) : null}
            {settings.openingHours ? (
              <>
                <dt>Giờ mở cửa</dt>
                <dd>{settings.openingHours}</dd>
              </>
            ) : null}
            {settings.hotline ? (
              <>
                <dt>Hotline</dt>
                <dd>{settings.hotline}</dd>
              </>
            ) : null}
          </dl>
          {maps ? (
            <a className={styles.btn} href={maps} target="_blank" rel="noopener noreferrer">
              <MapPin size={20} aria-hidden="true" /> Chỉ đường
            </a>
          ) : null}
        </div>
      </section>

      <section id="home-posts" className={styles.section} aria-labelledby="home-posts-h">
        <div className={styles.head}>
          <h2 id="home-posts-h" className={styles.h2}>
            Góc tư vấn
          </h2>
          <Link className={styles.cta} href="/tu-van">
            Xem tất cả <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
        {posts.length > 0 ? (
          <ul className={styles.three}>
            {posts.map((p) => (
              <li key={p.id} className={styles.post}>
                <div className={styles.postPic}>
                  {p.cover ? <Image className={styles.postImg} src={p.cover} alt="" fill sizes="(min-width: 1024px) 400px, 100vw" /> : <PhotoFrame label="Ảnh bài viết" ratio="16 / 9" />}
                </div>
                <h3 className={styles.postTitle}>
                  <Link className={styles.postLink} href={`/tu-van/${p.slug}`}>
                    {p.title}
                  </Link>
                </h3>
                {p.excerpt ? <p className={styles.muted}>{p.excerpt}</p> : null}
                <p className={styles.date}>{formatDateVi(p.date)}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.muted}>Bài tư vấn đang được viết.</p>
        )}
      </section>
    </div>
  )
}
