import type { DefaultServerCellComponentProps } from 'payload'

import { StatusBadge, qty, type Tone } from '@/components/staff/ui'

import styles from '../fields/fields.module.css'

const DEFAULT_LOW_STOCK = 3

export type StockState = { key: 'ok' | 'low' | 'out' | 'negative'; tone: Tone; label: string }

/** Tình trạng tồn của một mã: âm, hết (0), sắp hết (≤ ngưỡng, mặc định 3), còn hàng. Cùng quy tắc với huy hiệu menu. */
export function stockState(stockQty: number, threshold: number | null | undefined): StockState {
  if (stockQty < 0) return { key: 'negative', tone: 'danger', label: 'Tồn âm' }
  if (stockQty === 0) return { key: 'out', tone: 'danger', label: 'Hết hàng' }
  if (stockQty <= (threshold ?? DEFAULT_LOW_STOCK)) return { key: 'low', tone: 'warn', label: 'Sắp hết' }
  return { key: 'ok', tone: 'ok', label: 'Còn hàng' }
}

/** Ô "Tồn kho" ở danh sách sản phẩm: số tồn, kèm chữ "Sắp hết" / "Hết hàng" / "Tồn âm" (không chỉ màu). */
export function StockCell({ cellData, rowData }: DefaultServerCellComponentProps) {
  if (typeof cellData !== 'number') return null
  const s = stockState(cellData, rowData?.lowStockThreshold as number | null | undefined)
  return (
    <span className={styles.cellStock}>
      <span className={[styles.cellQty, s.key === 'low' ? styles.low : s.key === 'ok' ? '' : styles.danger].filter(Boolean).join(' ')}>{qty(cellData)}</span>
      {s.key !== 'ok' && <StatusBadge tone={s.tone}>{s.label}</StatusBadge>}
    </span>
  )
}
