import { DownloadSimple } from '@phosphor-icons/react/dist/ssr'

import { Button, Notice, qty } from '@/components/staff/ui'
import { LEDGER_EXPORT_LIMIT } from '@/lib/staff/ledgerList'

const NOTE_ID = 'ledger-export-note'

const tooMany = (total: number, limit: number) => total > limit

/**
 * Nút "Tải Excel" của Sổ kho. Quá `limit` dòng (mặc định 20.000, như endpoint) thì nút bị khóa và trỏ tới lời giải
 * thích trong `LedgerExportNotice`; ngoài ra là liên kết tải file (không gọi trước endpoint dựng file).
 */
export function LedgerExportButton({ total, href, limit = LEDGER_EXPORT_LIMIT }: { total: number; href: string; limit?: number }) {
  return tooMany(total, limit) ? (
    <Button icon={<DownloadSimple />} disabled aria-describedby={NOTE_ID}>
      Tải Excel
    </Button>
  ) : (
    <Button href={href} icon={<DownloadSimple />} download prefetch={false}>
      Tải Excel
    </Button>
  )
}

/** Lời giải thích vì sao không tải Excel được; không quá `limit` dòng thì không hiện gì. */
export function LedgerExportNotice({ total, limit = LEDGER_EXPORT_LIMIT }: { total: number; limit?: number }) {
  if (!tooMany(total, limit)) return null
  return (
    <Notice tone="warn">
      <span id={NOTE_ID}>
        Kỳ này có {qty(total)} dòng, quá {qty(limit)} dòng nên không tải Excel được. Chọn kỳ ngắn hơn hoặc lọc theo sản phẩm, lý do.
      </span>
    </Notice>
  )
}
