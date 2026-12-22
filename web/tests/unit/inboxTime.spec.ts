import { describe, expect, it } from 'vitest'

import { HUMAN_AGENT_WINDOW_MS, isQuietHours, MESSENGER_WINDOW_MS, PAUSE_MS, PRIVATE_REPLY_WINDOW_MS, vnDayStart, vnHour } from '@/lib/inbox/time'

describe('giờ Việt Nam của hộp thư', () => {
  it('isQuietHours đúng ranh giới', () => {
    expect(isQuietHours(new Date('2026-12-22T16:59:59Z'))).toBe(false)
    expect(isQuietHours(new Date('2026-12-22T17:00:00Z'))).toBe(true)
    expect(isQuietHours(new Date('2026-12-22T21:59:59Z'))).toBe(true)
    expect(isQuietHours(new Date('2026-12-22T22:00:00Z'))).toBe(false)
  })

  it('vnHour cộng 7 giờ và quay vòng qua nửa đêm', () => {
    expect(vnHour(new Date('2026-12-22T03:00:00Z'))).toBe(10)
    expect(vnHour(new Date('2026-12-22T17:00:00Z'))).toBe(0)
    expect(vnHour(new Date('2026-12-22T16:59:59Z'))).toBe(23)
  })

  it('vnDayStart', () => {
    expect(vnDayStart(new Date('2026-12-22T18:30:00Z')).toISOString()).toBe('2026-12-22T17:00:00.000Z')
    expect(vnDayStart(new Date('2026-12-22T16:59:59Z')).toISOString()).toBe('2026-12-21T17:00:00.000Z')
    expect(vnDayStart(new Date('2026-12-22T17:00:00Z')).toISOString()).toBe('2026-12-22T17:00:00.000Z')
  })

  it('các khoảng thời gian cố định', () => {
    expect(PAUSE_MS).toBe(12 * 3600_000)
    expect(MESSENGER_WINDOW_MS).toBe(24 * 3600_000)
    expect(HUMAN_AGENT_WINDOW_MS).toBe(7 * 24 * 3600_000)
    expect(PRIVATE_REPLY_WINDOW_MS).toBe(7 * 24 * 3600_000)
  })
})
