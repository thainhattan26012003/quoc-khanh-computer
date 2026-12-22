import { loadInboxList, parseInboxQuery } from '@/lib/inbox/staffRead'

import { staffEndpoint, staffJson } from './respond'

/** `GET /api/staff/inbox?kenh=&trang-thai=&trang=` → danh sách hội thoại của trang Hộp thư. */
export const staffInboxListEndpoint = staffEndpoint({
  path: '/staff/inbox',
  method: 'get',
  handler: async (req) => {
    const sp: Record<string, string | string[] | undefined> = req.searchParams
      ? Object.fromEntries(req.searchParams.entries())
      : (req.query as Record<string, string | string[] | undefined>) ?? {}
    return staffJson(await loadInboxList(req.payload, parseInboxQuery(sp)))
  },
})
