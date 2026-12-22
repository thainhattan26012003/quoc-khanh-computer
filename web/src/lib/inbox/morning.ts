import type { Payload } from 'payload'

import { isUnanswered, recentMessages } from './store'
import { vnDayStart } from './time'

const PAGE = 50

/**
 * Hội thoại messenger/bình luận còn để bot trả lời (status 'bot', không đang tạm dừng), khách nhắn từ 0:00 giờ Việt Nam
 * hôm nay (tin đêm, lúc bot nghỉ) và tin cuối (theo thứ tự lưu, bỏ qua tin gửi lỗi) là của khách. Tin ban ngày hôm qua
 * còn chưa trả lời thì đã có người hay bot lo từ lúc đó: 5 giờ sáng không trả lời muộn. Mới trước, tối đa `limit`.
 */
export async function findUnanswered(payload: Payload, now: Date, limit: number): Promise<number[]> {
  const found: number[] = []
  const nowIso = now.toISOString()
  for (let page = 1; found.length < limit; page++) {
    const res = await payload.find({
      collection: 'conversations',
      overrideAccess: true,
      depth: 0,
      limit: PAGE,
      page,
      sort: ['-lastInboundAt', '-id'],
      where: {
        and: [
          { channel: { in: ['messenger', 'comment'] } },
          { status: { equals: 'bot' } },
          { or: [{ botPausedUntil: { exists: false } }, { botPausedUntil: { less_than_equal: nowIso } }] },
          { lastInboundAt: { greater_than_equal: vnDayStart(now).toISOString() } },
        ],
      },
    })
    for (const c of res.docs) {
      if (isUnanswered(await recentMessages(payload, c.id, 30, 'arrival'))) {
        found.push(c.id)
        if (found.length >= limit) break
      }
    }
    if (!res.hasNextPage) break
  }
  return found
}
