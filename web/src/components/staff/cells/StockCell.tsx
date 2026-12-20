import type { DefaultServerCellComponentProps } from 'payload'

import { StatusBadge, qty, type Tone } from '@/components/staff/ui'
import { DEFAULT_LOW_STOCK, STOCK_STATUS_LABEL, stockStatus, type StockRow } from '@/lib/staff/stockList'

import styles from '../fields/fields.module.css'

const TONE: Record<StockRow['status'], Tone> = { ok: 'ok', low: 'warn', out: 'danger', negative: 'danger' }

/** Huy hiệu tình trạng tồn (quy tắc `stockStatus` của Tồn kho; ngưỡng trống thì 3): chữ + màu theo nghĩa. */
export function stockBadge(stockQty: number, threshold: number | null | undefined): { key: StockRow['status']; tone: Tone; label: string } {
  const key = stockStatus(stockQty, threshold ?? DEFAULT_LOW_STOCK)
  return { key, tone: TONE[key], label: STOCK_STATUS_LABEL[key] }
}

/** Ô "Tồn kho" ở danh sách sản phẩm: số tồn, kèm chữ "Sắp hết" / "Hết hàng" / "Tồn âm" (không chỉ màu). */
export function StockCell({ cellData, rowData }: DefaultServerCellComponentProps) {
  if (typeof cellData !== 'number') return null
  const s = stockBadge(cellData, rowData?.lowStockThreshold as number | null | undefined)
  return (
    <span className={styles.cellStock}>
      <span className={[styles.cellQty, s.key === 'low' ? styles.low : s.key === 'ok' ? '' : styles.danger].filter(Boolean).join(' ')}>{qty(cellData)}</span>
      {s.key !== 'ok' && <StatusBadge tone={s.tone}>{s.label}</StatusBadge>}
    </span>
  )
}
