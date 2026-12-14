export type SendResult = { ok: boolean; error?: string }

/** Never put the token or the URL into a returned error or a log line. */
export async function sendZaloBot(text: string): Promise<SendResult> {
  const token = process.env.ZALO_BOT_TOKEN
  const chatId = process.env.ZALO_BOT_CHAT_ID
  if (!token || !chatId) return { ok: false, error: 'not_configured' }
  try {
    const res = await fetch(`https://bot-api.zaloplatforms.com/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
      signal: AbortSignal.timeout(8000),
    })
    const json = (await res.json().catch(() => null)) as { ok?: boolean; error_code?: number | string } | null
    if (json?.ok === true) return { ok: true }
    return { ok: false, error: String(json?.error_code ?? res.status) }
  } catch (e) {
    return { ok: false, error: e instanceof Error && e.name === 'TimeoutError' ? 'timeout' : 'network' }
  }
}
