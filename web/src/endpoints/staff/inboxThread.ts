import { humanAgentEnabled } from '@/lib/inbox/social'
import { loadThread } from '@/lib/inbox/staffRead'

import { notFound, parseId, staffEndpoint, staffJson } from './respond'

/** `GET /api/staff/inbox/:id` → `InboxThread` (luồng tin và cửa sổ trả lời). */
export const staffInboxThreadEndpoint = staffEndpoint({
  path: '/staff/inbox/:id',
  method: 'get',
  handler: async (req) => {
    const id = parseId(req.routeParams?.id)
    if (id === null) return staffJson({ error: 'Id không hợp lệ' }, 400)
    const thread = await loadThread(req.payload, id, new Date(), humanAgentEnabled())
    return thread ? staffJson(thread) : notFound('Không tìm thấy hội thoại')
  },
})
