import { postgresAdapter } from '@payloadcms/db-postgres'
import { resendAdapter } from '@payloadcms/email-resend'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { s3Storage } from '@payloadcms/storage-s3'
import { vi } from '@payloadcms/translations/languages/vi'
import path from 'path'

import { staffEndpoints } from '@/admin/endpoints'
import { zernioWebhookEndpoint } from '@/endpoints/webhooks/zernio'
import { chatEndpoint } from '@/endpoints/chat'
import { inboxMorningEndpoint } from '@/endpoints/cron/inboxMorning'
import { staffViews } from '@/admin/views'
import { resolvePoolMax } from '@/lib/dbPool'
import { buildConfig, type Plugin } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { AuditLogs } from './collections/AuditLogs'
import { Brands } from './collections/Brands'
import { Categories } from './collections/Categories'
import { Conversations } from './collections/Conversations'
import { InboxMessages } from './collections/InboxMessages'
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
      graphics: { Logo: '/components/staff/shell/AdminLogo#AdminLogo', Icon: '/components/staff/shell/AdminIcon#AdminIcon' },
      // Menu trái tự viết (kế hoạch mục 4.6) và bảng lệnh Ctrl+K bọc toàn bộ quản trị.
      Nav: '/components/staff/shell/StaffNav#StaffNav',
      providers: ['/components/staff/shell/FontVars#FontVars', '/components/staff/shell/CommandPalette#CommandPalette'],
      // Màn hình nghiệp vụ (mục 3.2): Tổng quan thay view dashboard; Phiếu kho, Tồn kho, Sổ kho, Báo cáo, Excel, Tạo đơn nhanh.
      views: staffViews,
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
    Conversations,
    InboxMessages,
  ],
  globals: [SiteSettings],
  // JSON cho trình duyệt của quản trị: /api/staff/* (mục 5.3). Chép mảng: Payload thêm endpoint gốc của nó vào mảng này.
  endpoints: [...staffEndpoints, zernioWebhookEndpoint, inboxMorningEndpoint, chatEndpoint],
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
