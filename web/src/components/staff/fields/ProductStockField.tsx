import { BookOpen } from '@phosphor-icons/react/dist/ssr'
import Link from 'next/link'
import type { Payload, UIFieldServerProps } from 'payload'
import { connection } from 'next/server'
import { Suspense, type ReactNode } from 'react'

import { stockBadge } from '@/components/staff/cells/StockCell'
import { Button, DataTable, Notice, Skeleton, StatusBadge, dmyHm, money, qty, signedQty, type Column } from '@/components/staff/ui'
import type { LedgerListRow } from '@/lib/staff/ledgerList'
import { loadProductStock, type ProductStock } from '@/lib/staff/productStock'

import styles from './fields.module.css'

const HEADING_ID = 'product-stock-h'

/**
 * Khối chỉ đọc "Tồn kho" trong form sản phẩm (trường `ui`, server component): tồn, giá vốn bình quân, giá trị tồn,
 * bán 30 ngày, đủ bán, 10 dòng sổ kho gần nhất và nút "Xem thẻ kho".
 */
export function ProductStockField({ id, req, data }: UIFieldServerProps) {
  // Có giá vốn: Payload chỉ dựng form cho người đã đăng nhập, vẫn kiểm lại.
  if (!req?.user) return null
  const productId = typeof id === 'number' ? id : typeof id === 'string' && /^\d{1,9}$/.test(id) ? Number(id) : null
  if (productId === null) {
    return (
      <section className={styles.block} aria-labelledby={HEADING_ID}>
        <div className={styles.head}>
          <h2 className={styles.title} id={HEADING_ID}>
            Tồn kho
          </h2>
        </div>
        <p className={styles.note}>Lưu sản phẩm rồi nhập hàng bằng phiếu kho (Kho → Phiếu kho).</p>
      </section>
    )
  }
  const threshold = typeof data?.lowStockThreshold === 'number' ? data.lowStockThreshold : null
  return (
    <section className={styles.block} aria-labelledby={HEADING_ID}>
      <Suspense
        fallback={
          <>
            <StockHead productId={productId} />
            <div className={styles.pad}>
              <Skeleton rows={6} />
            </div>
          </>
        }
      >
        <ProductStockBody payload={req.payload} productId={productId} threshold={threshold} />
      </Suspense>
    </section>
  )
}

function StockHead({ productId, badge }: { productId: number; badge?: ReactNode }) {
  return (
    <div className={styles.head}>
      <h2 className={styles.title} id={HEADING_ID}>
        Tồn kho {badge}
      </h2>
      <span className={styles.headAction}>
        <Button href={`/admin/bao-cao?tab=the-kho&product=${productId}`} icon={<BookOpen />}>
          Xem thẻ kho
        </Button>
      </span>
      <p className={styles.lead}>Số trong sổ kho tới lúc này. Giá vốn bình quân liên hoàn.</p>
    </div>
  )
}

async function ProductStockBody({ payload, productId, threshold }: { payload: Payload; productId: number; threshold: number | null }) {
  // Next (cacheComponents) không cho đọc new Date() trước khi phần này được đánh dấu là theo từng request.
  await connection()
  let s: ProductStock | null
  try {
    s = await loadProductStock(payload, productId, new Date())
  } catch (err) {
    payload.logger.error({ err, productId }, 'Không tải được số liệu tồn kho')
    s = null
  }
  if (!s) {
    return (
      <>
        <StockHead productId={productId} />
        <div className={styles.pad}>
          <Notice tone="warn">Không tải được số liệu tồn kho. Tải lại trang để thử lại.</Notice>
        </div>
      </>
    )
  }
  const state = stockBadge(s.stockQty, threshold)
  const qtyCls = state.key === 'low' ? styles.low : state.key === 'ok' ? undefined : styles.danger
  return (
    <>
      <StockHead productId={productId} badge={<StatusBadge tone={state.tone}>{state.label}</StatusBadge>} />
      <dl className={styles.facts} style={{ ['--n' as string]: 5 }}>
        <div className={styles.fact}>
          <dt>Tồn</dt>
          <dd className={qtyCls}>{qty(s.stockQty)}</dd>
        </div>
        <div className={styles.fact}>
          <dt>Giá vốn bình quân</dt>
          <dd>{money(s.avgCost)}</dd>
        </div>
        <div className={styles.fact}>
          <dt>Giá trị tồn</dt>
          <dd>{money(s.stockValue)}</dd>
        </div>
        <div className={styles.fact}>
          <dt>Bán 30 ngày</dt>
          <dd>{qty(s.sold30)}</dd>
        </div>
        <div className={styles.fact}>
          <dt>Đủ bán</dt>
          <dd>
            {s.sold30 <= 0 ? (
              <>
                — <small>không bán trong 30 ngày</small>
              </>
            ) : (
              `${qty(s.daysLeft ?? 0)} ngày`
            )}
          </dd>
        </div>
      </dl>
      {s.recent.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>Chưa có dòng sổ kho nào.</p>
          <p>Tồn chỉ đổi qua phiếu kho và đơn hàng. Mã mới thường bắt đầu bằng phiếu tồn đầu kỳ hoặc phiếu nhập mua.</p>
        </div>
      ) : (
        <section aria-labelledby="product-ledger-h">
          <h3 className={styles.sub} id="product-ledger-h">
            {s.recent.length} dòng sổ kho gần nhất
          </h3>
          <DataTable caption="Dòng sổ kho gần nhất" columns={LEDGER_COLUMNS} rows={s.recent} rowKey={(r) => r.id} empty={null} capHeight={false} />
        </section>
      )}
    </>
  )
}

const LEDGER_COLUMNS: Column<LedgerListRow>[] = [
  { key: 'occurredAt', header: 'Thời điểm', cell: (r) => <span className={styles.nowrap}>{dmyHm(r.occurredAt)}</span> },
  {
    key: 'doc',
    header: 'Chứng từ',
    cell: (r) =>
      r.docHref ? (
        <Link href={r.docHref} className={`${styles.code} ${styles.link}`}>
          {r.docCode || '(chưa có số)'}
        </Link>
      ) : (
        <span className={styles.muted}>—</span>
      ),
  },
  { key: 'reason', header: 'Lý do', cell: (r) => <span className={styles.nowrap}>{r.reasonLabel}</span> },
  {
    key: 'qtyChange',
    header: 'Đổi',
    align: 'right',
    cell: (r) => <span className={r.qtyChange > 0 ? styles.ok : r.qtyChange < 0 ? styles.danger : undefined}>{signedQty(r.qtyChange)}</span>,
  },
  { key: 'unitCost', header: 'Đơn giá vốn', align: 'right', cell: (r) => (r.unitCost == null ? '—' : money(r.unitCost)) },
  { key: 'qtyAfter', header: 'Tồn sau', align: 'right', cell: (r) => (r.qtyAfter == null ? '—' : qty(r.qtyAfter)) },
]
