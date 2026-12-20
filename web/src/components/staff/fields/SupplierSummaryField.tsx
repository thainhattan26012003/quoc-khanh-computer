import { Plus } from '@phosphor-icons/react/dist/ssr'
import type { Payload, UIFieldServerProps } from 'payload'
import { connection } from 'next/server'
import { Suspense } from 'react'

import { Button, DataTable, Notice, Skeleton, VoucherStatus, VoucherTypeChip, dmy, money, qty, type Column } from '@/components/staff/ui'
import { vnDay } from '@/lib/inventory/voucherTypes'
import { loadSupplierSummary, type SupplierSummary } from '@/lib/staff/supplierSummary'
import type { VoucherListRow } from '@/lib/staff/voucherList'

import styles from './fields.module.css'

type TopProduct = SupplierSummary['topProducts'][number]

const HEADING_ID = 'supplier-purchases-h'

/**
 * Khối chỉ đọc "Mua hàng" trong form nhà cung cấp (trường `ui`, server component): mua trong tháng, trong năm,
 * số phiếu, lần nhập gần nhất, 10 phiếu gần đây (dẫn tới phiếu), 5 mặt hàng mua nhiều nhất.
 */
export function SupplierSummaryField({ id, req }: UIFieldServerProps) {
  // Payload chỉ dựng form cho người đã đăng nhập; vẫn kiểm lại trước khi đọc số mua.
  if (!req?.user) return null
  const supplierId = typeof id === 'number' ? id : typeof id === 'string' && /^\d{1,9}$/.test(id) ? Number(id) : null
  return (
    <section className={styles.block} aria-labelledby={HEADING_ID}>
      <div className={styles.head}>
        <h2 className={styles.title} id={HEADING_ID}>
          Mua hàng
        </h2>
        {supplierId !== null && <p className={styles.lead}>Theo phiếu nhập mua đã ghi sổ, tiền gồm VAT.</p>}
      </div>
      {supplierId === null ? (
        <p className={styles.note}>Lưu nhà cung cấp để xem lịch sử mua hàng.</p>
      ) : (
        <Suspense fallback={<div className={styles.pad}><Skeleton rows={6} /></div>}>
          <SupplierSummaryBody payload={req.payload} supplierId={supplierId} />
        </Suspense>
      )}
    </section>
  )
}

async function SupplierSummaryBody({ payload, supplierId }: { payload: Payload; supplierId: number }) {
  // Next (cacheComponents) không cho đọc new Date() trước khi phần này được đánh dấu là theo từng request.
  await connection()
  const now = new Date()
  let s: SupplierSummary | null
  try {
    s = await loadSupplierSummary(payload, supplierId, now)
  } catch (err) {
    payload.logger.error({ err, supplierId }, 'Không tải được số liệu mua hàng')
    s = null
  }
  if (!s) {
    return (
      <div className={styles.pad}>
        <Notice tone="warn">Không tải được số liệu mua hàng. Tải lại trang để thử lại.</Notice>
      </div>
    )
  }
  const today = vnDay(now)
  return (
    <>
      <dl className={styles.facts} style={{ ['--n' as string]: 4 }}>
        <div className={styles.fact}>
          <dt>Mua trong tháng {`${today.slice(5, 7)}/${today.slice(0, 4)}`}</dt>
          <dd>{money(s.purchasedMonth)}</dd>
        </div>
        <div className={styles.fact}>
          <dt>Mua trong năm {today.slice(0, 4)}</dt>
          <dd>{money(s.purchasedYear)}</dd>
        </div>
        <div className={styles.fact}>
          <dt>Số phiếu nhập</dt>
          <dd>{qty(s.voucherCount)}</dd>
        </div>
        <div className={styles.fact}>
          <dt>Lần nhập gần nhất</dt>
          <dd>{s.lastPurchaseAt ? dmy(s.lastPurchaseAt) : '—'}</dd>
        </div>
      </dl>
      {s.recent.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>Chưa nhập hàng từ nhà cung cấp này.</p>
          <p>Phiếu nhập mua đã ghi sổ sẽ hiện ở đây, kèm những mặt hàng mua nhiều nhất.</p>
          <div className={styles.emptyAction}>
            <Button href="/admin/kho/phieu/moi?type=purchase" icon={<Plus />}>
              Tạo phiếu nhập mua
            </Button>
          </div>
        </div>
      ) : (
        <div className={styles.cols}>
          <section aria-labelledby="supplier-recent-h">
            <h3 className={styles.sub} id="supplier-recent-h">
              {s.recent.length} phiếu gần đây
            </h3>
            <DataTable
              caption="Phiếu gần đây của nhà cung cấp"
              columns={RECENT_COLUMNS}
              rows={s.recent}
              rowKey={(r) => r.id}
              rowHref={(r) => `/admin/kho/phieu/${r.id}`}
              empty={null}
              capHeight={false}
            />
          </section>
          <section aria-labelledby="supplier-top-h">
            <h3 className={styles.sub} id="supplier-top-h">
              Mua nhiều nhất <span className={styles.subNote}>· theo số lượng</span>
            </h3>
            <DataTable
              caption="Mặt hàng mua nhiều nhất"
              columns={TOP_COLUMNS}
              rows={s.topProducts}
              rowKey={(r) => r.id}
              empty={<p className={styles.note}>Chưa có phiếu nhập mua đã ghi sổ.</p>}
              capHeight={false}
            />
          </section>
        </div>
      )}
    </>
  )
}

const RECENT_COLUMNS: Column<VoucherListRow>[] = [
  { key: 'code', header: 'Số phiếu', cell: (r) => <span className={styles.code}>{r.code ?? '(chưa có số)'}</span> },
  { key: 'type', header: 'Loại', cell: (r) => <VoucherTypeChip type={r.type} /> },
  { key: 'docDate', header: 'Ngày', cell: (r) => <span className={styles.nowrap}>{dmy(r.docDate)}</span> },
  { key: 'lineCount', header: 'Dòng', align: 'right', cell: (r) => qty(r.lineCount) },
  {
    key: 'total',
    header: 'Tổng cộng',
    align: 'right',
    cell: (r) => (r.total == null ? '—' : <span className={r.status === 'cancelled' ? styles.muted : undefined}>{money(r.total)}</span>),
  },
  { key: 'status', header: 'Trạng thái', cell: (r) => <VoucherStatus status={r.status} /> },
]

const TOP_COLUMNS: Column<TopProduct>[] = [
  {
    key: 'name',
    header: 'Mặt hàng',
    cell: (r) => (
      <span className={styles.item}>
        <span className={styles.itemName} title={r.name}>
          {r.name}
        </span>
        <span className={styles.itemSku}>{r.sku}</span>
      </span>
    ),
  },
  { key: 'qty', header: 'SL', align: 'right', cell: (r) => qty(r.qty) },
  { key: 'amount', header: 'Tiền hàng', align: 'right', cell: (r) => money(r.amount) },
]
