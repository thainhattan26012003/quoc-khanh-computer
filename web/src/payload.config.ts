import { postgresAdapter } from '@payloadcms/db-postgres'
import { resendAdapter } from '@payloadcms/email-resend'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { s3Storage } from '@payloadcms/storage-s3'
import { vi } from '@payloadcms/translations/languages/vi'
import path from 'path'

import { resolvePoolMax } from '@/lib/dbPool'
import { buildConfig, type Plugin } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { AuditLogs } from './collections/AuditLogs'
import { Brands } from './collections/Brands'
import { Categories } from './collections/Categories'
import { Media } from './collections/Media'
import { Pages } from './collections/Pages'
import { Posts } from './collections/Posts'
import { Inquiries } from './collections/Inquiries'
import { InventoryVouchers } from './collections/InventoryVouchers'
import { Orders } from './collections/Orders'
import { Products } from './collections/Products'
import { RequestLogs } from './collections/RequestLogs'
import { StockMovements } from './collections/StockMovements'
import { Suppliers } from './collections/Suppliers'
import { Users } from './collections/Users'
import { SiteSettings } from './globals/SiteSettings'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

const secret = process.env.PAYLOAD_SECRET
if (!secret) throw new Error('Thiếu biến môi trường PAYLOAD_SECRET')
const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error('Thiếu biến môi trường DATABASE_URL')

const plugins: Plugin[] = []
if (process.env.S3_BUCKET) {
  plugins.push(
    s3Storage({
      collections: { media: true },
      bucket: process.env.S3_BUCKET,
      config: {
        endpoint: process.env.S3_ENDPOINT,
        forcePathStyle: true,
        region: process.env.S3_REGION,
        credentials: {
          accessKeyId: process.env.S3_ACCESS_KEY_ID || '',
          secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
        },
      },
    }),
  )
}

export default buildConfig({
  admin: {
    user: Users.slug,
    // Chỉ nền sáng, theo bảng màu trang khách (app/(payload)/custom.scss).
    theme: 'light',
    dateFormat: 'dd/MM/yyyy',
    meta: { titleSuffix: ' · Quốc Khánh Computer' },
    components: {
      beforeDashboard: ['/components/admin/DashboardBlocks#DashboardBlocks'],
      graphics: { Logo: '/components/staff/shell/AdminLogo#AdminLogo', Icon: '/components/staff/shell/AdminIcon#AdminIcon' },
      providers: ['/components/staff/shell/FontVars#FontVars'],
    },
    importMap: { baseDir: path.resolve(dirname) },
  },
  i18n: { supportedLanguages: { vi }, fallbackLanguage: 'vi' },
  collections: [
    Users,
    Media,
    Categories,
    Brands,
    Products,
    Posts,
    Pages,
    AuditLogs,
    Orders,
    InventoryVouchers,
    StockMovements,
    Suppliers,
    Inquiries,
    RequestLogs,
  ],
  globals: [SiteSettings],
  editor: lexicalEditor(),
  secret,
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  db: postgresAdapter({
    // Production schema comes from these migrations (`pnpm payload migrate`); push only runs outside NODE_ENV=production.
    migrationDir: path.resolve(dirname, 'migrations'),
    pool: { connectionString: databaseUrl, max: resolvePoolMax(process.env.DATABASE_POOL_MAX) },
  }),
  ...(process.env.RESEND_API_KEY
    ? {
        email: resendAdapter({
          defaultFromAddress: process.env.EMAIL_FROM || 'onboarding@resend.dev',
          defaultFromName: process.env.EMAIL_FROM_NAME || 'Cửa hàng',
          apiKey: process.env.RESEND_API_KEY,
        }),
      }
    : {}),
  sharp,
  plugins,
})
