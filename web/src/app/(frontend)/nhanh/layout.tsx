import Link from 'next/link'
import type { ReactNode } from 'react'

// Tiny staff header shared by the staff-only /nhanh pages.
export default function StaffLayout({ children }: { children: ReactNode }) {
  return (
    <div>
      <nav
        aria-label="Nhân viên"
        style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', padding: '8px 0 16px', fontSize: 15, fontWeight: 600 }}
      >
        <span style={{ color: 'var(--c-muted)', fontWeight: 500 }}>Nhân viên</span>
        <Link href="/nhanh/tao-don">Tạo đơn nhanh</Link>
        <Link href="/nhanh/excel">Excel</Link>
        <Link href="/nhanh/bao-cao">Báo cáo</Link>
        {/* Payload admin has its own root layout: a plain link (full page load) is what Link would do anyway. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/admin" style={{ marginLeft: 'auto' }}>
          Quản trị
        </a>
      </nav>
      {children}
    </div>
  )
}
