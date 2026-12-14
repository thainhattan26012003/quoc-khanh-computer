import { formatVnd } from '@/lib/domain/money'

import styles from './Checkout.module.css'

export function VietQr({ url, total, code }: { url: string; total: number; code: string }) {
  return (
    <section className={styles.qr} aria-labelledby="vietqr-title">
      <h2 id="vietqr-title" className={styles.h2}>
        Chuyển khoản bằng mã QR
      </h2>
      {/* External QR image (img.vietqr.io); next/image would need a remote pattern for no benefit. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className={styles.qrImg} src={url} alt={`Mã QR chuyển khoản ${formatVnd(total)} cho đơn ${code}`} width={280} height={280} />
      <p className={styles.hintLine}>Số tiền và nội dung chuyển khoản (mã đơn) đã có sẵn trong mã. Mở app ngân hàng và quét mã.</p>
    </section>
  )
}
