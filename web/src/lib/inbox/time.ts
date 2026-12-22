export const PAUSE_MS = 12 * 3600_000
export const MESSENGER_WINDOW_MS = 24 * 3600_000
export const HUMAN_AGENT_WINDOW_MS = 7 * 24 * 3600_000
export const PRIVATE_REPLY_WINDOW_MS = 7 * 24 * 3600_000

/** Nhắn riêng người bình luận: một lần mỗi bình luận, trong 7 ngày kể từ lúc bình luận. */
export function privateReplyOpen(privateReplySent: boolean | null | undefined, commentAt: Date, now: Date): boolean {
  return !privateReplySent && now.getTime() - commentAt.getTime() < PRIVATE_REPLY_WINDOW_MS
}

// Giờ Việt Nam = UTC+7, không có giờ mùa hè.
const VN_OFFSET_MS = 7 * 3600_000
const DAY_MS = 24 * 3600_000

export function vnHour(now: Date): number {
  return new Date(now.getTime() + VN_OFFSET_MS).getUTCHours()
}

/** Bot nghỉ từ 0:00 đến 4:59 giờ Việt Nam. */
export function isQuietHours(now: Date): boolean {
  return vnHour(now) < 5
}

/** 0:00 giờ Việt Nam của ngày chứa `now`, theo UTC. */
export function vnDayStart(now: Date): Date {
  const local = now.getTime() + VN_OFFSET_MS
  return new Date(local - (((local % DAY_MS) + DAY_MS) % DAY_MS) - VN_OFFSET_MS)
}
