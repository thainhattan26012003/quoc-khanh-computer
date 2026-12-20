import { ArrowDown, ArrowUp } from '@phosphor-icons/react/dist/ssr'
import Link from 'next/link'
import type { CSSProperties, ReactNode } from 'react'

import styles from './DataTable.module.css'

export type Column<T> = { key: string; header: ReactNode; align?: 'left' | 'right'; sortable?: boolean; width?: string; cell: (r: T) => ReactNode }

export type DataTableProps<T> = {
  columns: Column<T>[]
  rows: T[]
  rowKey: (r: T) => string | number
  /** Bấm cả hàng để mở. Liên kết nằm ở ô đầu (ô thứ hai khi `stickyFirst`), phủ cả hàng. */
  rowHref?: (r: T) => string
  /** Các hàng `<tr>` của `<tfoot>` (hàng tổng, chữ đậm, kẻ đôi phía trên). */
  footer?: ReactNode
  empty: ReactNode
  /** Tên bảng cho trình đọc màn hình; cũng là tên của khung cuộn. */
  caption: string
  sort?: { key: string; dir: 'asc' | 'desc'; hrefFor: (key: string) => string }
  /** Khóa cột đầu khi cuộn ngang (như `stickyCols={1}`). */
  stickyFirst?: boolean
  /**
   * Khóa N cột đầu khi cuộn ngang (ưu tiên hơn `stickyFirst`). Với 2, cột đầu có bề rộng cố định bằng `columns[0].width`
   * (mặc định 56px, chữ trong ô không được rộng hơn) để cột thứ hai dính ngay sau nó.
   */
  stickyCols?: 1 | 2
  /**
   * Mặc định `true`: từ 720px trở lên khung cao tối đa `100dvh − 260px` và cuộn dọc bên trong, nhờ vậy tiêu đề cột dính.
   * `false` cho bảng ngắn nằm trong khối (vd. 8 dòng "Cần nhập hàng"): không cuộn dọc trong khung, tiêu đề không dính.
   * Dưới 720px không bao giờ giới hạn chiều cao (trang cuộn, bảng chỉ cuộn ngang).
   */
  capHeight?: boolean
}

/**
 * Bảng kiểu sổ kho (server component): đường kẻ ngang mảnh, số căn phải, tiêu đề dính, khung cuộn ngang riêng
 * (`role="region"`, `tabIndex=0` để cuộn được bằng bàn phím). Sắp xếp là liên kết thật (`sort.hrefFor`), không cần JS.
 */
export function DataTable<T>({ columns, rows, rowKey, rowHref, footer, empty, caption, sort, stickyFirst = false, stickyCols, capHeight = true }: DataTableProps<T>) {
  const frozen = stickyCols ?? (stickyFirst ? 1 : 0)
  // Ô dính là khối định vị: lớp phủ của liên kết hàng phải nằm ở ô không dính đầu tiên thì mới phủ được cả hàng.
  const linkCol = frozen > 0 && columns.length > frozen ? frozen : 0
  const alignCls = (c: Column<T>) => (c.align === 'right' ? styles.right : undefined)
  // Hai cột dính: cột đầu rộng cố định (biến --sticky-first), nội dung bọc trong khối cùng bề rộng để bảng không nới cột.
  const fixedFirst = frozen === 2
  const firstWidth = columns[0]?.width ?? '56px'
  const inFirst = (i: number, node: ReactNode) => (fixedFirst && i === 0 ? <div className={styles.fixedCell}>{node}</div> : node)
  return (
    <div className={[styles.wrap, capHeight ? styles.capped : ''].filter(Boolean).join(' ')} role="region" aria-label={caption} tabIndex={0}>
      <table
        className={[styles.table, frozen > 0 ? styles.sticky : '', fixedFirst ? styles.sticky2 : ''].filter(Boolean).join(' ')}
        style={fixedFirst ? ({ '--sticky-first': firstWidth } as CSSProperties) : undefined}
      >
        <caption className={styles.caption}>{caption}</caption>
        <thead>
          <tr>
            {columns.map((c, i) => {
              const active = sort?.key === c.key
              const Arrow = sort?.dir === 'asc' ? ArrowUp : ArrowDown
              return (
                <th
                  key={c.key}
                  scope="col"
                  className={alignCls(c)}
                  data-align={c.align ?? 'left'}
                  style={c.width && !(fixedFirst && i === 0) ? { width: c.width } : undefined}
                  aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                >
                  {inFirst(
                    i,
                    c.sortable && sort ? (
                      <Link href={sort.hrefFor(c.key)} className={styles.sortLink}>
                        {c.header}
                        {active && <Arrow className={styles.sortIcon} aria-hidden="true" />}
                      </Link>
                    ) : (
                      c.header
                    ),
                  )}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className={styles.empty}>
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((r) => {
              const href = rowHref?.(r)
              return (
                <tr key={rowKey(r)} className={href ? styles.linkRow : undefined}>
                  {columns.map((c, i) => (
                    <td key={c.key} className={alignCls(c)}>
                      {inFirst(
                        i,
                        href && i === linkCol ? (
                          <Link href={href} className={styles.rowLink}>
                            {c.cell(r)}
                          </Link>
                        ) : (
                          c.cell(r)
                        ),
                      )}
                    </td>
                  ))}
                </tr>
              )
            })
          )}
        </tbody>
        {footer && rows.length > 0 && <tfoot>{footer}</tfoot>}
      </table>
    </div>
  )
}
