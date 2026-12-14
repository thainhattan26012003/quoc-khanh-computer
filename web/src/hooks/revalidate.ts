import { revalidateTag } from 'next/cache'
import { after } from 'next/server'

/**
 * Clears cached reads once the response is out, which is after the operation's transaction committed.
 * Clearing inside the transaction lets a page render in between cache the old row as fresh, and it stays
 * wrong until the next edit. Outside a request (scripts) `after` throws, so clear straight away; with no
 * Next context at all revalidateTag throws too and there is nothing to clear.
 */
export function revalidateAfterCommit(tags: (string | null | undefined)[]) {
  const clear = () => {
    try {
      for (const tag of new Set(tags)) if (tag) revalidateTag(tag, { expire: 0 })
    } catch {
      // No Next request context: nothing to revalidate.
    }
  }
  try {
    after(clear)
  } catch {
    clear()
  }
}
