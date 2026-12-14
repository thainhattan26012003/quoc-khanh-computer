import { NextResponse, type NextRequest } from 'next/server'

import { isUnknownCatalogPath, type KnownPaths } from '@/lib/domain/knownPaths'

/**
 * With Cache Components the page shell is sent before the page body runs, so a notFound() in a content page can
 * only answer 200 + noindex. Checking the URL here, before rendering starts, gives crawlers a real 404.
 * The known paths stay in memory for a minute. An unknown URL always refetches them (concurrent misses share one
 * fetch) before answering 404, so a product published a moment ago is never turned away. If the list cannot be
 * read, the request goes through and the page decides as before.
 *
 * The 404 itself: the page is fetched again with RENDER_AS_IS (this proxy then steps aside), so it renders the
 * site's not-found UI for the original URL, and its body is returned under a 404 status set here. A rewrite with
 * { status: 404 } is not enough: on the first render after a cold start Next answers that rewrite with 200.
 */
const FRESH_MS = 60_000
const RENDER_AS_IS = 'x-qk-render-as-is'
let known: { paths: KnownPaths; at: number } | null = null
let inflight: Promise<KnownPaths | null> | null = null

function load(origin: string): Promise<KnownPaths | null> {
  inflight ??= fetch(new URL('/known-paths.json', origin), { cache: 'no-store' })
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      known = { paths: (await res.json()) as KnownPaths, at: Date.now() }
      return known.paths
    })
    .catch((e: unknown) => {
      console.warn(`[proxy] known-paths.json unreadable, letting the page decide: ${e instanceof Error ? e.message : String(e)}`)
      return null
    })
    .finally(() => {
      inflight = null
    })
  return inflight
}

async function notFoundResponse(request: NextRequest): Promise<Response> {
  const headers = new Headers(request.headers)
  headers.set(RENDER_AS_IS, '1')
  try {
    const page = await fetch(request.url, { headers, redirect: 'manual', cache: 'no-store' })
    const out = new Headers(page.headers)
    // fetch already decoded the body; the server re-encodes what it sends.
    out.delete('content-encoding')
    out.delete('content-length')
    out.set('cache-control', 'no-store')
    return new Response(page.body, { status: 404, headers: out })
  } catch {
    return NextResponse.next()
  }
}

export async function proxy(request: NextRequest) {
  if (request.headers.get(RENDER_AS_IS)) return NextResponse.next()
  const { pathname, origin } = request.nextUrl
  const cached = known && Date.now() - known.at < FRESH_MS ? known.paths : null
  if (cached && !isUnknownCatalogPath(pathname, cached)) return NextResponse.next()
  const fresh = await load(origin)
  if (!fresh || !isUnknownCatalogPath(pathname, fresh)) return NextResponse.next()
  return notFoundResponse(request)
}

export const config = {
  // Pages only: no API, admin, Next internals or files (anything with a dot).
  matcher: ['/((?!api/|admin|_next/|.*\\.).*)'],
}
