import { z } from 'zod'

import { fieldErrorsOf, readJson } from '@/endpoints/shared'
import { setStatus } from '@/lib/inbox/staffWrite'

import { notFound, parseId, staffEndpoint, staffJson } from './respond'

const Body = z.object({ action: z.enum(['to_bot', 'take_over', 'done']) })

/** `POST /api/staff/inbox/:id/status` `{ action }` → 200 `{ ok: true }`. */
export const staffInboxStatusEndpoint = staffEndpoint({
  path: '/staff/inbox/:id/status',
  method: 'post',
  handler: async (req) => {
    const id = parseId(req.routeParams?.id)
    if (id === null) return staffJson({ error: 'Id không hợp lệ' }, 400)
    const parsed = Body.safeParse(await readJson(req))
    if (!parsed.success) return staffJson({ error: 'Dữ liệu không hợp lệ', fields: fieldErrorsOf(parsed.error) }, 400)
    const exists = await req.payload.count({ collection: 'conversations', overrideAccess: true, where: { id: { equals: id } } })
    if (exists.totalDocs === 0) return notFound('Không tìm thấy hội thoại')
    await setStatus(req.payload, id, parsed.data.action, new Date())
    return staffJson({ ok: true })
  },
})
