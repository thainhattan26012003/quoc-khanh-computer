import type { Payload } from 'payload'

/** Sends to site-settings.notifyEmail through Payload's configured email adapter. */
export async function sendEmail(
  subject: string,
  text: string,
  ctx: { payload: Pick<Payload, 'sendEmail'>; to?: string | null },
): Promise<{ ok: boolean }> {
  if (!ctx.to) return { ok: false }
  try {
    await ctx.payload.sendEmail({ to: ctx.to, subject, text })
    return { ok: true }
  } catch {
    return { ok: false }
  }
}
