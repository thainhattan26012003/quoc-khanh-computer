import type { PayloadRequest } from 'payload'

import { qty } from '@/components/staff/ui/fmt'
import { ledgerWorkbook } from '@/lib/excel/ledgerSheet'
import { company } from '@/lib/inventory/printData'
import { LEDGER_EXPORT_LIMIT, loadLedgerList, parseLedgerExport } from '@/lib/staff/ledgerList'
import { staffEndpoint, staffJson, tooLarge } from './respond'

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/**
 * Thân của endpoint xuất Sổ kho, tách ra để test hạ được ngưỡng `limit`. Tham số sai → 400; quá `limit` dòng → 413
 * `too_large` (không dựng file); ngoài ra xlsx mọi dòng khớp lọc, cùng thứ tự với màn hình.
 * Không tự kiểm đăng nhập: chỉ gọi qua `staffExportLedgerEndpoint` (staffEndpoint trả 401 trước).
 */
export async function exportLedgerResponse(req: PayloadRequest, limit = LEDGER_EXPORT_LIMIT): Promise<Response> {
  const q = parseLedgerExport((req.query ?? {}) as Record<string, string | string[] | undefined>, new Date(), limit)
  if ('error' in q) return staffJson({ error: 'bad_request', message: q.error }, 400)
  // Đếm trước (đọc một dòng) để không nạp tới `limit` dòng rồi mới từ chối.
  const { total } = await loadLedgerList(req.payload, { ...q, pageSize: 1 })
  if (total > limit) {
    return tooLarge(`Kỳ này có ${qty(total)} dòng, quá ${qty(limit)} dòng nên không tải Excel được. Chọn kỳ ngắn hơn hoặc lọc theo sản phẩm, lý do.`)
  }
  const [{ rows }, info] = await Promise.all([loadLedgerList(req.payload, q), company(req.payload)])
  const wb = ledgerWorkbook(info.legalName, q.from, q.to, rows)
  return new Response((await wb.xlsx.writeBuffer()) as ArrayBuffer, {
    status: 200,
    headers: { 'Content-Type': XLSX, 'Content-Disposition': `attachment; filename="so-kho_${q.from}_${q.to}.xlsx"` },
  })
}

/** `GET /api/staff/export/so-kho?from=&to=&product=&reason=&code=&cancelled=` → xlsx, tối đa 20.000 dòng (nút "Tải Excel" ở Sổ kho). */
export const staffExportLedgerEndpoint = staffEndpoint({
  path: '/staff/export/so-kho',
  method: 'get',
  handler: (req) => exportLedgerResponse(req),
})
