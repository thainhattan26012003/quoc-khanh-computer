import { z } from 'zod'

import { fieldErrorsOf, readJson } from '@/endpoints/shared'
import { getSocialApi, humanAgentEnabled } from '@/lib/inbox/social'
import { staffReply } from '@/lib/inbox/staffWrite'

import { notFound, parseId, staffEndpoint, staffJson } from './respond'

const Body = z.object({
  kind: z.enum(['message', 'public', 'private']),
  text: z.string().trim().min(1, 'Nhập nội dung trả lời').max(2000, 'Tối đa 2000 ký tự'),
  clientKey: z.string().uuid('Mã gửi không hợp lệ'),
})

const CONFLICT = new Set(['not_allowed', 'outside_window', 'private_reply_used'])

/** `POST /api/staff/inbox/:id/reply` → 200 `{ ok: true }`, 409 (không được gửi), 502 (Zernio lỗi). */
export const staffInboxReplyEndpoint = staffEndpoint({
  path: '/staff/inbox/:id/reply',
  method: 'post',
  handler: async (req, user) => {
    const id = parseId(req.routeParams?.id)
    if (id === null) return staffJson({ error: 'Id không hợp lệ' }, 400)
    const parsed = Body.safeParse(await readJson(req))
    if (!parsed.success) return staffJson({ error: 'Dữ liệu không hợp lệ', fields: fieldErrorsOf(parsed.error) }, 400)
    const exists = await req.payload.count({ collection: 'conversations', overrideAccess: true, where: { id: { equals: id } } })
    if (exists.totalDocs === 0) return notFound('Không tìm thấy hội thoại')
    const result = await staffReply(req.payload, id, parsed.data, user.id, {
      social: getSocialApi(),
      now: new Date(),
      humanAgent: humanAgentEnabled(),
    })
    if (result.ok) return staffJson(result)
    return staffJson(result, CONFLICT.has(result.error) ? 409 : 502)
  },
})
