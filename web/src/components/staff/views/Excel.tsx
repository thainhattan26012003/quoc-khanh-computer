import type { AdminViewServerProps } from 'payload'

import { PageHeader } from '@/components/staff/ui'
import { StaffView, staffCtx } from '@/lib/staff/view'

import styles from './Excel.module.css'
import { ExcelCard } from './excel/ExcelCard'

/**
 * Nhập / xuất Excel (`/admin/excel`, kế hoạch mục 4.7h): sản phẩm (xem trước rồi mới áp dụng), tồn đầu kỳ và kiểm kê
 * (tạo phiếu nháp). Không đọc dữ liệu ở server: mọi việc qua endpoint Excel có sẵn, gọi từ trình duyệt.
 */
export async function Excel(props: AdminViewServerProps) {
  await staffCtx(props)
  return (
    <StaffView props={props} title="Nhập / xuất Excel">
      <PageHeader
        title="Nhập / xuất Excel"
        description="Sửa sản phẩm hàng loạt, nhập tồn đầu kỳ và số kiểm kê bằng file Excel."
      />
      <div className={styles.grid}>
        <ExcelCard kind="products" />
        <ExcelCard kind="opening" />
        <ExcelCard kind="stocktake" />
      </div>
    </StaffView>
  )
}
