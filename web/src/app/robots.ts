import type { MetadataRoute } from 'next'

import { absoluteUrl } from '@/lib/domain/pages'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/nhanh', '/api', '/dat-hang', '/gio-hang', '/tra-don', '/tim-kiem'] },
    sitemap: absoluteUrl('/sitemap.xml', process.env.NEXT_PUBLIC_SITE_URL),
  }
}
