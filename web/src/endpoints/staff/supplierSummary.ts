import { loadSupplierSummary } from '@/lib/staff/supplierSummary'

import { notFound, parseId, staffEndpoint, staffJson } from './respond'

/** `GET /api/staff/suppliers/:id/summary` → `SupplierSummary` (khối "Mua hàng" trong form nhà cung cấp). */
export const staffSupplierSummaryEndpoint = staffEndpoint({
  path: '/staff/suppliers/:id/summary',
  method: 'get',
  handler: async (req) => {
    const id = parseId(req.routeParams?.id)
    if (id === null) return staffJson({ error: 'Id không hợp lệ' }, 400)
    const summary = await loadSupplierSummary(req.payload, id, new Date())
    return summary ? staffJson(summary) : notFound('Không tìm thấy nhà cung cấp')
  },
})
