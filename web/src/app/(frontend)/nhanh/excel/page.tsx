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
        Tải file sản phẩm về, sửa giá hoặc tồn kho, rồi tải lên lại. Dòng khớp SKU sẽ được cập nhật.
      </p>
      <p style={{ color: 'var(--c-muted)', margin: '0 0 24px' }}>
        Cột <b>Tồn lúc xuất</b> là số tồn tại thời điểm tải file, đừng sửa. Khi nhập, hệ thống chỉ cộng/trừ phần chênh giữa cột <b>Tồn</b> và cột này, nên các đơn đã chốt sau lúc tải file vẫn được giữ. Sửa số lượng thì sửa cột <b>Tồn</b>; để nguyên thì tồn kho không đổi. Chỉ file tải từ hệ thống mới đổi được tồn kho của sản phẩm đã có; file tự soạn, chép sang file khác hoặc thiếu cột <b>Tồn lúc xuất</b> thì bỏ qua tồn kho (sản phẩm tạo mới vẫn nhận tồn trong file). Mỗi file tải về chỉ áp phần chênh một lần: nhập lại cùng file không cộng thêm, sửa tiếp rồi nhập lại thì chỉ áp phần mới sửa. Dòng để Tồn bằng Tồn lúc xuất thì không đụng tới tồn kho; muốn bỏ một lần nhập đã áp thì sửa tồn trong trang quản trị. Ô giá ghi <b>Liên hệ</b> giữ chế độ báo giá và giữ nguyên giá đã lưu; nhập số thì đặt giá và tắt báo giá. Sản phẩm mới cần cột <b>Trạng thái</b> = Đã đăng, nếu không sẽ ở Nháp.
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
