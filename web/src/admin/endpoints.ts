import type { Endpoint } from 'payload'

import { staffExportLedgerEndpoint } from '@/endpoints/staff/exportLedger'
import { staffExportStockEndpoint } from '@/endpoints/staff/exportStock'
import { staffInboxListEndpoint } from '@/endpoints/staff/inboxList'
import { staffInboxReplyEndpoint } from '@/endpoints/staff/inboxReply'
import { staffInboxStatusEndpoint } from '@/endpoints/staff/inboxStatus'
import { staffInboxThreadEndpoint } from '@/endpoints/staff/inboxThread'
import { staffProductsIndexEndpoint } from '@/endpoints/staff/productsIndex'
import { staffProductStockEndpoint } from '@/endpoints/staff/productStock'
import { staffSearchEndpoint } from '@/endpoints/staff/search'
import { staffSupplierSummaryEndpoint } from '@/endpoints/staff/supplierSummary'
import { staffTodoEndpoint } from '@/endpoints/staff/todo'
import { staffVoucherPreviewEndpoint } from '@/endpoints/staff/voucherPreview'

/**
 * Endpoint JSON của quản trị, dưới `/api/staff/*` (kế hoạch mục 5.3), khai báo ở cấp gốc `endpoints` của Payload.
 * Danh sách cố định từ T3: task sau chỉ thay thân trong file của mình, không sửa file này.
 */
export const staffEndpoints: Endpoint[] = [
  staffTodoEndpoint,
  staffSearchEndpoint,
  staffProductsIndexEndpoint,
  staffVoucherPreviewEndpoint,
  staffSupplierSummaryEndpoint,
  staffProductStockEndpoint,
  staffExportStockEndpoint,
  staffExportLedgerEndpoint,
  staffInboxListEndpoint,
  staffInboxThreadEndpoint,
  staffInboxReplyEndpoint,
  staffInboxStatusEndpoint,
]
