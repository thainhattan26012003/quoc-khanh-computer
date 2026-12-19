'use client'

import { formatVnd } from '@/lib/domain/money'
import type { PrintDoc } from '@/lib/inventory/printData'

import styles from './PrintSheet.module.css'

const WATERMARK: Record<PrintDoc['status'], string | null> = { draft: 'NHÁP', posted: null, cancelled: 'ĐÃ HỦY' }

export function PrintSheet({ doc }: { doc: PrintDoc }) {
  const count = doc.columns === 'count'
  const mark = WATERMARK[doc.status]
  return (
    <div className={styles.page}>
      <div className={styles.toolbar}>
        <button type="button" className={styles.printBtn} onClick={() => window.print()}>
          In
        </button>
      </div>
      <article className={styles.sheet}>
        {mark ? (
          <div className={styles.watermark} aria-hidden="true">
            {mark}
          </div>
        ) : null}
        <header className={styles.head}>
          <div className={styles.company}>
            <b data-testid="print-company">{doc.company.legalName}</b>
            {doc.company.address ? <div>Địa chỉ: {doc.company.address}</div> : null}
            {doc.company.taxCode ? <div>MST: {doc.company.taxCode}</div> : null}
          </div>
          <div className={styles.codeBox}>
            <div>Số: <b>{doc.code}</b></div>
            <div>Ngày {doc.date}</div>
          </div>
        </header>

        <h1 className={styles.title}>{doc.title}</h1>

        <dl className={styles.info}>
          {doc.party ? (
            <>
              <dt>{doc.party.label}:</dt>
              <dd>{doc.party.name}</dd>
              {doc.party.address ? (
                <>
                  <dt>Địa chỉ:</dt>
                  <dd>{doc.party.address}</dd>
                </>
              ) : null}
            </>
          ) : null}
          {doc.reference ? (
            <>
              <dt>Chứng từ:</dt>
              <dd>{doc.reference}</dd>
            </>
          ) : null}
          <dt>{count ? 'Nội dung:' : 'Lý do:'}</dt>
          <dd>{doc.description}</dd>
          {count && doc.postedAt ? (
            <>
              <dt>Ghi sổ lúc:</dt>
              <dd>{doc.postedAt}</dd>
            </>
          ) : null}
        </dl>

        <table className={styles.table}>
          <thead>
            <tr>
              <th>STT</th>
              <th>Mã hàng</th>
              <th>Tên hàng</th>
              <th>ĐVT</th>
              {count ? (
                <>
                  <th>Tồn sổ sách</th>
                  <th>Thực đếm</th>
                  <th>Thừa</th>
                  <th>Thiếu</th>
                </>
              ) : (
                <>
                  <th>Số lượng</th>
                  <th>Đơn giá</th>
                  <th>Thành tiền</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {doc.lines.map((l, i) => (
              <tr key={`${l.sku}-${i}`}>
                <td className={styles.c}>{i + 1}</td>
                <td>{l.sku}</td>
                <td>{l.name}</td>
                <td className={styles.c}>{l.unit}</td>
                {count ? (
                  <>
                    <td className={styles.n}>{l.systemQty ?? 0}</td>
                    <td className={styles.n}>{l.qty}</td>
                    <td className={styles.n}>{(l.diff ?? 0) > 0 ? l.diff : ''}</td>
                    <td className={styles.n}>{(l.diff ?? 0) < 0 ? -(l.diff ?? 0) : ''}</td>
                  </>
                ) : (
                  <>
                    <td className={styles.n}>{l.qty}</td>
                    <td className={styles.n}>{formatVnd(l.unitPrice)}</td>
                    <td className={styles.n}>{formatVnd(l.amount)}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
          {count ? null : (
            <tfoot>
              <tr>
                <td colSpan={6} className={styles.r}>
                  Tổng cộng
                </td>
                <td className={styles.n}>
                  <b>{formatVnd(doc.total)}</b>
                </td>
              </tr>
            </tfoot>
          )}
        </table>

        {count ? (
          <div className={styles.opinion}>
            <div>Ý kiến xử lý chênh lệch:</div>
          </div>
        ) : (
          <p className={styles.words}>
            Tổng số tiền (viết bằng chữ): <i>{doc.totalInWords}</i>
          </p>
        )}

        <div className={styles.signers} style={{ gridTemplateColumns: `repeat(${doc.signers.length}, 1fr)` }}>
          {doc.signers.map((s) => (
            <div key={s} className={styles.signer}>
              <b>{s}</b>
              <span>(Ký, họ tên)</span>
            </div>
          ))}
        </div>
      </article>
    </div>
  )
}
