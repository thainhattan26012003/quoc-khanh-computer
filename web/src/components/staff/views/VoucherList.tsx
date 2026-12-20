import type { AdminViewServerProps } from 'payload'

import {
  Button,
  DataTable,
  EmptyState,
  FilterBar,
  Notice,
  PageHeader,
  Pagination,
  Tabs,
  VoucherStatus,
  VoucherTypeChip,
  dmy,
  money,
  qty,
  type Column,
} from '@/components/staff/ui'
import { NewVoucherMenu } from '@/components/staff/views/voucher/NewVoucherMenu'
import { VOUCHER_STATUS_LABEL, VOUCHER_TYPES, type VoucherStatus as Status, type VoucherType } from '@/lib/inventory/voucherTypes'
import { staffCtx, StaffView } from '@/lib/staff/view'
import { loadVoucherList, parseVoucherQuery, voucherListHref, type VoucherListRow, type VoucherQuery } from '@/lib/staff/voucherList'

import styles from './VoucherList.module.css'

const STATUS_TABS: (Status | 'all')[] = ['all', 'draft', 'posted', 'cancelled']
const NONE = <span className={styles.muted}>—</span>

const COLUMNS: Column<VoucherListRow>[] = [
  {
    key: 'code',
    header: 'Số phiếu',
    cell: (r) => (r.code ? <span className={styles.code}>{r.code}</span> : <span className={styles.noCode}>(chưa có số)</span>),
  },
  { key: 'type', header: 'Loại', cell: (r) => <VoucherTypeChip type={r.type} /> },
  { key: 'docDate', header: 'Ngày chứng từ', cell: (r) => <span className={styles.num}>{dmy(r.docDate)}</span> },
  {
    key: 'party',
    header: 'Đối tượng',
    cell: (r) =>
      r.party ? (
        <span className={[styles.party, r.type === 'customer_return' ? styles.code : ''].filter(Boolean).join(' ')} title={r.party}>
          {r.party}
        </span>
      ) : (
        NONE
      ),
  },
  { key: 'lineCount', header: 'Số dòng', align: 'right', cell: (r) => qty(r.lineCount) },
  { key: 'total', header: 'Tổng cộng', align: 'right', cell: (r) => (r.total == null ? NONE : money(r.total)) },
  { key: 'status', header: 'Trạng thái', cell: (r) => <VoucherStatus status={r.status} /> },
]

/** Số bộ lọc đang bật (trạng thái là tab, không tính). */
const activeFilters = (q: VoucherQuery) => [q.type, q.from, q.to, q.supplierId, q.q].filter((v) => v != null).length

/** Phiếu kho, danh sách (`/admin/kho/phieu`): tab trạng thái, lọc trên URL, 25 phiếu một trang, mới nhất trước. */
export async function VoucherList(props: AdminViewServerProps) {
  const ctx = await staffCtx(props)
  let q = parseVoucherQuery(ctx.sp)
  const [firstList, suppliers] = await Promise.all([
    loadVoucherList(ctx.payload, q),
    ctx.payload.find({ collection: 'suppliers', pagination: false, sort: 'name', depth: 0, select: { name: true }, overrideAccess: true }),
  ])
  let list = firstList
  // Trang quá số trang (liên kết cũ, phiếu vừa bị xóa): hiện trang cuối thay vì bảng trống.
  if (list.rows.length === 0 && list.total > 0 && q.page > 1) {
    q = { ...q, page: Math.ceil(list.total / q.pageSize) }
    list = await loadVoucherList(ctx.payload, q)
  }
  const filters = activeFilters(q)
  // Tham số ngày sai bị bỏ (kế hoạch mục 5.4): báo cho người dùng thay vì lặng lẽ bỏ.
  const droppedDate = (ctx.sp.from && !q.from) || (ctx.sp.to && !q.to)
  const reversed = q.from && q.to && q.from > q.to
  const resetHref = voucherListHref({ status: q.status, page: 1, pageSize: q.pageSize })
  const firstUse = filters === 0 && list.counts.all === 0

  return (
    <StaffView props={props} title="Phiếu kho">
      <PageHeader title="Phiếu kho" actions={<NewVoucherMenu />} />
      <Tabs
        label="Trạng thái phiếu"
        active={q.status}
        items={STATUS_TABS.map((s) => ({
          key: s,
          label: s === 'all' ? 'Tất cả' : VOUCHER_STATUS_LABEL[s],
          href: voucherListHref(q, { status: s, page: 1 }),
          count: list.counts[s],
        }))}
      />
      <FilterBar resetHref={resetHref} active={filters}>
        {q.status !== 'all' && <input type="hidden" name="status" value={q.status} />}
        <label>
          Loại
          <select name="type" defaultValue={q.type ?? ''}>
            <option value="">Tất cả</option>
            {(Object.keys(VOUCHER_TYPES) as VoucherType[]).map((t) => (
              <option key={t} value={t}>
                {VOUCHER_TYPES[t].label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Từ ngày
          <input type="date" name="from" defaultValue={q.from ?? ''} />
        </label>
        <label>
          Đến ngày
          <input type="date" name="to" defaultValue={q.to ?? ''} />
        </label>
        <label>
          Nhà cung cấp
          <select name="supplier" defaultValue={q.supplierId ?? ''} className={styles.supplier}>
            <option value="">Tất cả</option>
            {suppliers.docs.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.search}>
          Tìm
          <input type="search" name="q" defaultValue={q.q ?? ''} placeholder="Số phiếu hoặc số hóa đơn" maxLength={60} />
        </label>
      </FilterBar>
      {droppedDate && (
        <Notice tone="warn" title="Ngày lọc không hợp lệ">
          Ngày phải có dạng ngày/tháng/năm có thật. Đã bỏ ngày đó khỏi bộ lọc.
        </Notice>
      )}
      {reversed && (
        <Notice tone="warn" title="Từ ngày nằm sau Đến ngày">
          Không có phiếu nào trong khoảng này. Đổi lại hai ngày để xem phiếu.
        </Notice>
      )}
      <section className={styles.panel}>
        {firstUse ? (
          <EmptyState
            title="Chưa có phiếu nào."
            body="Bắt đầu bằng phiếu tồn đầu kỳ."
            action={
              <Button href="/admin/excel" variant="secondary">
                Nhập tồn đầu kỳ từ Excel
              </Button>
            }
          />
        ) : (
          <>
            <DataTable
              caption="Phiếu kho, mới nhất trước"
              columns={COLUMNS}
              rows={list.rows}
              rowKey={(r) => r.id}
              rowHref={(r) => `/admin/kho/phieu/${r.id}`}
              empty={
                filters > 0 ? (
                  <EmptyState
                    title="Không có phiếu nào khớp bộ lọc."
                    body="Đổi điều kiện lọc, hoặc xóa lọc để xem mọi phiếu."
                    action={<Button href={resetHref}>Xóa lọc</Button>}
                  />
                ) : (
                  <EmptyState title="Không có phiếu nào ở trạng thái này." body="Chọn tab khác để xem các phiếu còn lại." />
                )
              }
            />
            <Pagination page={q.page} pageSize={q.pageSize} total={list.total} unit="phiếu" hrefFor={(p) => voucherListHref(q, { page: p })} />
          </>
        )}
      </section>
    </StaffView>
  )
}
