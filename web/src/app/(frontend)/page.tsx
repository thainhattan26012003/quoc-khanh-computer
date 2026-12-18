import { ArrowRight, ChatCircleDots, MapPin, CreditCard, Truck, ImageSquare } from '@phosphor-icons/react/dist/ssr'
import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'

import { FeaturedTabs } from '@/components/home/FeaturedTabs'
import { GamingMoment } from '@/components/home/GamingMoment'
import { HeroSearch } from '@/components/home/HeroSearch'
import { PhotoFrame } from '@/components/home/PhotoFrame'
import { PrebuiltCard } from '@/components/home/PrebuiltCard'
import { ProductCard } from '@/components/store/ProductCard'
import { ZaloButton } from '@/components/store/ZaloButton'
import { categoryHref } from '@/lib/categoryPath'
import { getCategoryTree, type CategoryNode } from '@/lib/data/categories'
import { getCategoryCovers, getGamingProducts, getHomeFeatured, getPosts, getPrebuiltByTier } from '@/lib/data/content'
import { getSettings } from '@/lib/data/settings'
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
  const [settings, tree, featured, prebuilt, posts] = await Promise.all([getSettings(), getCategoryTree(), getHomeFeatured(), getPrebuiltByTier(), getPosts(3)])
  const tops = tree.slice(0, 6)
  const [gaming, covers] = await Promise.all([getGamingProducts(accentIds(tree)), getCategoryCovers(tops.map((n) => ({ id: n.id, ids: subtreeIds(n) })))])
  const maps = mapsDirectionsUrl(settings.address)
  const greeting = settings.zaloGreeting
  const heroFact = [settings.address && `Cửa hàng tại ${settings.address}`, settings.openingHours && `Mở cửa ${settings.openingHours}`].filter(Boolean).join(' · ')
  // Stand-in until the store photo exists: one best seller from each of four shelves on the light accent panel.
  const collage = tops.map((n) => covers[n.id]).filter((src): src is string => Boolean(src)).slice(0, 4)
  const accentTop = tree.find((n) => n.theme === 'accent') ?? firstAccent(tree)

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
        <div className={`${styles.heroPic} ${styles.enter}`}>
          {collage.length >= 3 ? (
            <div className={styles.collage} aria-hidden="true">
              {collage.map((src, i) => (
                <Image key={src} className={styles.collageImg} src={src} alt="" width={420} height={420} sizes="(min-width: 900px) 320px, 1px" priority={i === 0} />
              ))}
            </div>
          ) : (
            <PhotoFrame label="Ảnh quầy cửa hàng / bàn lắp ráp" ratio="4 / 3" />
          )}
        </div>
      </section>

      <section id="home-categories" className={styles.section} aria-labelledby="home-cats-h">
        <h2 id="home-cats-h" className={styles.h2}>
          Danh mục sản phẩm
        </h2>
        <ul className={styles.tiles}>
          {tops.map((c) => {
            const pic = c.image ?? covers[c.id]
            return (
              <li key={c.id}>
                <Link className={styles.tile} href={categoryHref(c, tree)}>
                  <span className={styles.tilePic}>
                    {pic ? (
                      <Image className={styles.tileImg} src={pic} alt="" fill sizes="(min-width: 1100px) 140px, 30vw" />
                    ) : (
                      <span className={styles.tilePh} aria-hidden="true">
                        <ImageSquare size={40} weight="light" />
                      </span>
                    )}
                  </span>
                  <span className={styles.tileName}>{c.name}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      </section>

      <section id="home-featured" className={styles.section} aria-labelledby="home-feat-h">
        <h2 id="home-feat-h" className={styles.h2}>
          Sản phẩm nổi bật
        </h2>
        <FeaturedTabs best={featured.best.map(toCard)} fresh={featured.fresh.map(toCard)} />
      </section>

      <section id="home-prebuilt" className={styles.section} aria-labelledby="home-pc-h">
        <div className={styles.head}>
          <h2 id="home-pc-h" className={styles.h2}>
            PC dựng sẵn theo ngân sách
          </h2>
          <Link className={styles.cta} href="/build-pc">
            Nhờ build theo ngân sách <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
        {prebuilt.length > 0 ? (
          <ul className={styles.four}>
            {prebuilt.map((pc) => (
              <li key={pc.id}>
                <PrebuiltCard pc={pc} />
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.muted}>
            Chưa có cấu hình dựng sẵn. Bạn có thể gửi ngân sách qua trang <Link href="/build-pc">Build PC</Link>.
          </p>
        )}
      </section>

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
            <ul className={styles.four}>
              {gaming.map((p) => (
                <li key={p.id}>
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
                  {p.cover ? <Image className={styles.tileImg} src={p.cover} alt="" fill sizes="(min-width: 1024px) 400px, 100vw" /> : <PhotoFrame label="Ảnh bài viết" ratio="16 / 9" />}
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
