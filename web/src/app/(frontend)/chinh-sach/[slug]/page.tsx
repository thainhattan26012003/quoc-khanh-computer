import { RichText } from '@payloadcms/richtext-lexical/react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { safeDecode } from '@/lib/domain/text'

import styles from '@/components/store/Prose.module.css'
import { getPageBySlug, getPageSlugs } from '@/lib/data/content'

export const instant = false

type Params = Promise<{ slug: string }>

export async function generateStaticParams() {
  const slugs = await getPageSlugs()
  return slugs.length ? slugs.map((slug) => ({ slug })) : [{ slug: '_' }]
}

async function load(params: Params) {
  const { slug } = await params
  const decoded = safeDecode(slug)
  const page = decoded === null ? null : await getPageBySlug(decoded)
  if (!page) notFound()
  return page
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const p = await load(params)
  return { title: `${p.title} | Quốc Khánh Computer`, alternates: { canonical: `/chinh-sach/${p.slug}` } }
}

export default async function PolicyPage({ params }: { params: Params }) {
  const page = await load(params)
  return (
    <article className={styles.page}>
      <h1 className={styles.h1}>{page.title}</h1>
      <div className={styles.prose}>{page.content ? <RichText data={page.content} /> : null}</div>
    </article>
  )
}
