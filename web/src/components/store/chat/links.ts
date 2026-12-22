/** A piece of a bot reply: plain text, or a link into the shop's own site. */
export type ReplyPart = { kind: 'text'; text: string } | { kind: 'link'; href: string }

const URL_RE = /https?:\/\/\S+/g
// Punctuation that closes the sentence right after a link is not part of it.
const TRAILING = '.,;:!?\'"…'

const count = (s: string, ch: string) => s.split(ch).length - 1

function trimUrl(raw: string): string {
  let url = raw
  for (;;) {
    const last = url.at(-1) ?? ''
    if (last && TRAILING.includes(last)) url = url.slice(0, -1)
    // "(xem https://…/san-pham/a)": the closing bracket belongs to the sentence unless the link opened one.
    else if (last === ')' && count(url, '(') < count(url, ')')) url = url.slice(0, -1)
    else return url
  }
}

/**
 * Splits a reply into text and links. Only URLs under `site` (NEXT_PUBLIC_SITE_URL) become links; any other URL
 * stays plain text. The parts are rendered as React text and <a> elements, never as HTML.
 */
export function splitSiteLinks(text: string, site: string): ReplyPart[] {
  const base = site.trim().replace(/\/+$/, '')
  const parts: ReplyPart[] = []
  let at = 0
  if (base) {
    for (const m of text.matchAll(URL_RE)) {
      const href = trimUrl(m[0])
      if (!href.startsWith(`${base}/`)) continue
      if (m.index > at) parts.push({ kind: 'text', text: text.slice(at, m.index) })
      parts.push({ kind: 'link', href })
      at = m.index + href.length
    }
  }
  if (at < text.length) parts.push({ kind: 'text', text: text.slice(at) })
  return parts
}
