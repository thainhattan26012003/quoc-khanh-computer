import type { ServerProps } from 'payload'

import { getDashboardData } from '@/lib/admin/dashboard'
import { formatVnd } from '@/lib/domain/money'

import s from './DashboardBlocks.module.css'

export async function DashboardBlocks({ payload }: ServerProps) {
  const d = await getDashboardData(payload, new Date())
  return (
    <section className={s.wrap} aria-label="Tổng quan cửa hàng">
      {d.notifyFailed > 0 && (
        <p className={s.alert} role="alert">
          {d.notifyFailed} đơn gần đây chưa báo được qua Zalo — kiểm tra Zalo Bot
        </p>
      )}
      <div className={s.grid}>
        <div className={s.card}>
          <h3>Đơn mới</h3>
          <p className={s.big}>
            {/* Rendered inside Payload's admin: a plain link keeps the admin's own navigation. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a className={s.link} href="/admin/collections/orders?where[status][equals]=new">
              {d.newOrders}
            </a>
          </p>
          <p className={s.sub}>đơn đang chờ xử lý</p>
        </div>
        <div className={s.card}>
          <h3>Doanh thu</h3>
          <p className={s.big}>{formatVnd(d.revenueToday)}</p>
          <p className={s.sub}>hôm nay · tháng này {formatVnd(d.revenueMonth)}</p>
        </div>
        <div className={s.card}>
          <h3>Giá trị tồn kho</h3>
          <p className={s.big}>{formatVnd(d.inventoryValue)}</p>
          <p className={s.sub}>theo giá vốn bình quân</p>
        </div>
        <div className={s.card}>
          <h3>Lãi gộp tháng này</h3>
          <p className={s.big}>{formatVnd(d.grossProfitMonth)}</p>
          <p className={s.sub}>doanh thu chưa VAT trừ giá vốn</p>
          {d.grossProfitCostMissing > 0 && (
            <p className={`${s.sub} ${s.low}`}>
              {d.grossProfitCostMissing} dòng bán chưa có giá vốn (tính 0): số này cao hơn thực tế
            </p>
          )}
        </div>
        <div className={s.card}>
          <h3>Sắp hết hàng</h3>
          {d.lowStock.length === 0 ? (
            <p className={s.empty}>Chưa có sản phẩm nào sắp hết.</p>
          ) : (
            <ul className={s.list}>
              {d.lowStock.map((p) => (
                <li key={p.id} className={s.row}>
                  <a className={s.link} href={`/admin/collections/products/${p.id}`}>
                    {p.name}
                  </a>
                  <span className={`${s.num} ${s.low}`}>{p.stockQty}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className={s.card}>
          <h3>Bán chạy tháng này</h3>
          {d.topSellers.length === 0 ? (
            <p className={s.empty}>Chưa có đơn nào trong tháng.</p>
          ) : (
            <ul className={s.list}>
              {d.topSellers.map((p) => (
                <li key={p.id} className={s.row}>
                  <span>{p.name}</span>
                  <span className={s.num}>{p.qty}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  )
}
