import { RichText } from '@payloadcms/richtext-lexical/react'
import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { safeDecode } from '@/lib/domain/text'

import { PhotoFrame } from '@/components/home/PhotoFrame'
import styles from '@/components/store/Prose.module.css'
import { ZaloButton } from '@/components/store/ZaloButton'
import { getPostBySlug, getPostSlugs } from '@/lib/data/content'
import { getSettings } from '@/lib/data/settings'
import { formatDateVi } from '@/lib/domain/pages'

export const instant = false

type Params = Promise<{ slug: string }>

export async function generateStaticParams() {
  const slugs = await getPostSlugs()
  return slugs.length ? slugs.map((slug) => ({ slug })) : [{ slug: '_' }]
}

async function load(params: Params) {
  const { slug } = await params
  const decoded = safeDecode(slug)
  const post = decoded === null ? null : await getPostBySlug(decoded)
  if (!post) notFound()
  return post
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const p = await load(params)
  return {
    title: `${p.title} | Góc tư vấn`,
    description: p.excerpt || undefined,
    alternates: { canonical: `/tu-van/${p.slug}` },
    openGraph: { title: p.title, description: p.excerpt || undefined, type: 'article', ...(p.cover ? { images: [p.cover] } : {}) },
  }
}

export default async function AdvicePostPage({ params }: { params: Params }) {
  const [post, settings] = await Promise.all([load(params), getSettings()])
  return (
    <article className={styles.page}>
      <p className={styles.crumbs}>
        <Link href="/tu-van">Góc tư vấn</Link>
      </p>
      <h1 className={styles.h1}>{post.title}</h1>
      <p className={styles.meta}>
        Đăng ngày <time dateTime={post.date}>{formatDateVi(post.date)}</time>
      </p>
      <div className={styles.cover}>
        {post.cover ? <Image className={styles.cardImg} src={post.cover} alt="" fill sizes="(min-width: 900px) 820px, 100vw" priority /> : <PhotoFrame label="Ảnh bìa bài viết" ratio="16 / 9" />}
      </div>
      <div className={styles.prose}>{post.content ? <RichText data={post.content} /> : null}</div>
      <div className={styles.actions}>
        <ZaloButton variant="primary" text={`${settings.zaloGreeting}, em đọc bài "${post.title}" và cần tư vấn thêm.`} />
      </div>
    </article>
  )
}
