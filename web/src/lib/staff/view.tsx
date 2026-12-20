import { DefaultTemplate } from '@payloadcms/next/templates'
import { HydrateAuthProvider, SetStepNav } from '@payloadcms/ui'
import { redirect } from 'next/navigation'
import { connection } from 'next/server'
import type { AdminViewServerProps, Payload } from 'payload'
import { formatAdminURL } from 'payload/shared'
import type { ReactNode } from 'react'

import type { User } from '@/payload-types'

export type StaffCtx = {
  payload: Payload
  user: User
  /** searchParams đã chuẩn hóa: phần tử đầu nếu là mảng. */
  sp: Record<string, string | undefined>
  /** Đoạn đường dẫn sau /admin, ví dụ ['kho', 'phieu', '12']. */
  segments: string[]
  now: Date
}

function segmentsOf(props: AdminViewServerProps): string[] {
  const s = props.params?.segments
  return Array.isArray(s) ? s : typeof s === 'string' ? [s] : []
}

/**
 * Chưa đăng nhập thì về trang đăng nhập, kèm `redirect` để quay lại đúng trang. Payload coi view có `path` riêng
 * (admin.components.views) là trang công khai và không tự chặn (utilities/isCustomAdminView.js), nên đây là lớp chặn
 * chính của các view đó; với /admin (dashboard) đây là lớp thứ hai.
 */
function requireUser(props: AdminViewServerProps): User {
  const user = (props.initPageResult?.req?.user ?? null) as (User & { collection?: string }) | null
  if (user && (!user.collection || user.collection === 'users')) return user
  const { admin: adminRoute } = props.payload.config.routes
  const segments = segmentsOf(props)
  const here = formatAdminURL({ adminRoute, path: segments.length ? `/${segments.join('/')}` : '' })
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(props.searchParams ?? {})) {
    for (const one of Array.isArray(v) ? v : v === undefined ? [] : [v]) qs.append(k, one)
  }
  const back = qs.size ? `${here}?${qs}` : here
  const login = formatAdminURL({
    adminRoute,
    path: props.payload.config.admin.routes.login as `/${string}`,
  })
  redirect(`${login}?redirect=${encodeURIComponent(back)}`)
}

/**
 * Mở đầu của mọi view quản trị: `const ctx = await staffCtx(props)`. Trả payload, người dùng, tham số URL đã chuẩn
 * hóa, các đoạn đường dẫn và thời điểm hiện tại. Đọc dữ liệu bằng `overrideAccess: true` chỉ sau bước này.
 */
export async function staffCtx(props: AdminViewServerProps): Promise<StaffCtx> {
  const user = requireUser(props)
  // Next (cacheComponents) không cho đọc new Date() trước khi trang được đánh dấu là theo từng request.
  await connection()
  const sp: Record<string, string | undefined> = {}
  for (const [k, v] of Object.entries(props.searchParams ?? {})) sp[k] = Array.isArray(v) ? v[0] : v
  return { payload: props.payload, user, sp, segments: segmentsOf(props), now: new Date() }
}

/**
 * Khung cho view có đường dẫn riêng (khoPhieu, khoTon…): Payload dựng những view này không kèm template
 * (getRouteData trả templateType undefined), nên bọc DefaultTemplate ở đây để có menu trái và thanh trên.
 * Không dùng cho Overview: view thay `dashboard` đã được Payload bọc sẵn.
 */
export function StaffView({
  props,
  title,
  children,
}: {
  props: AdminViewServerProps
  title: string
  children: ReactNode
}) {
  requireUser(props)
  const { initPageResult: init, payload } = props
  return (
    <DefaultTemplate
      i18n={init.req.i18n}
      locale={init.locale}
      params={props.params}
      payload={payload}
      permissions={init.permissions}
      req={init.req}
      searchParams={props.searchParams}
      user={props.user}
      viewActions={props.viewActions}
      viewType={props.viewType}
      visibleEntities={{
        collections: init.visibleEntities.collections,
        globals: init.visibleEntities.globals,
      }}
    >
      <HydrateAuthProvider permissions={init.permissions} />
      <SetStepNav nav={[{ label: title }]} />
      {/* Lề trang như các màn hình Payload (Sản phẩm, Đơn hàng…): gutter--left/right là class có sẵn của Payload. */}
      <div
        className="gutter--left gutter--right"
        style={{ paddingBottom: 'var(--spacing-view-bottom)' }}
      >
        {children}
      </div>
    </DefaultTemplate>
  )
}
