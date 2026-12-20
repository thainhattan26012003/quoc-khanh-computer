import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(__filename)

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Every static-generation worker opens its own Payload pool; many product pages would exhaust Postgres.
  experimental: { cpus: 2, staticGenerationMaxConcurrency: 4 },
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Old staff URLs, now admin screens. Answered by the server before any page renders (no shop header flash);
  // Next passes the query string through unchanged. 307, not 308: browsers cache a permanent redirect forever.
  redirects: async () =>
    [
      ['/nhanh/bao-cao', '/admin/bao-cao'],
      ['/nhanh/excel', '/admin/excel'],
      ['/nhanh/tao-don', '/admin/tao-don'],
    ].map(([source, destination]) => ({ source, destination, permanent: false })),
  images: {
    localPatterns: [
      {
        pathname: '/api/media/file/**',
      },
    ],
  },
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
  turbopack: {
    root: path.resolve(dirname),
  },
}

export default withPayload(nextConfig, { devBundleServerPackages: false })
