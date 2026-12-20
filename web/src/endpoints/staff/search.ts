import { staffSearch } from '@/lib/staff/search'

import { staffEndpoint, staffJson } from './respond'

/** `GET /api/staff/search?q=` → `StaffSearch` (bảng lệnh Ctrl+K). `q` thiếu hoặc không phải chuỗi thì coi là rỗng. */
export const staffSearchEndpoint = staffEndpoint({
  path: '/staff/search',
  method: 'get',
  handler: async (req) => {
    const raw = req.query?.q
    const q =
      typeof raw === 'string' ? raw : Array.isArray(raw) && typeof raw[0] === 'string' ? raw[0] : ''
    return staffJson(await staffSearch(req.payload, q))
  },
})
