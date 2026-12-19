import config from '@payload-config'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { getPayload } from 'payload'

import { ExcelPanel } from './ExcelPanel'

export const metadata = { title: 'Nhập / xuất Excel', robots: { index: false, follow: false } }

async function ExcelContent() {
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user) redirect('/admin/login')

  return (
    <section style={{ maxWidth: 640, margin: '0 auto' }}>
      <h1 style={{ fontSize: 24, margin: '0 0 8px' }}>Nhập / xuất Excel</h1>
      <p style={{ color: 'var(--c-muted)', margin: '0 0 24px' }}>
        Tải file sản phẩm về, sửa giá, tên, trạng thái, rồi tải lên lại. Dòng khớp SKU sẽ được cập nhật.
      </p>
      <p style={{ color: 'var(--c-muted)', margin: '0 0 24px' }}>
        Cột <b>Tồn</b> chỉ để xem: khi nhập, hệ thống bỏ qua cột này (dòng có Tồn khác tồn hiện tại sẽ có cảnh báo) và sản phẩm tạo mới luôn có tồn 0. Muốn đổi tồn thì lập phiếu kho trong admin, hoặc dùng hai khối bên dưới: <b>Tồn đầu kỳ</b> (nhập số lượng và giá nhập ban đầu) và <b>Kiểm kê</b> (nhập số đếm thực tế). Cả hai chỉ tạo phiếu nháp; bạn kiểm lại trong admin rồi bấm Ghi sổ. Ô giá ghi <b>Liên hệ</b> giữ chế độ báo giá và giữ nguyên giá đã lưu; nhập số thì đặt giá và tắt báo giá. Sản phẩm mới cần cột <b>Trạng thái</b> = Đã đăng, nếu không sẽ ở Nháp.
      </p>
      <ExcelPanel />
    </section>
  )
}

// Runtime data (cookies via headers) must sit under Suspense with cacheComponents.
export default function ExcelPage() {
  return (
    <Suspense fallback={null}>
      <ExcelContent />
    </Suspense>
  )
}
