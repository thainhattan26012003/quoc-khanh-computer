/** Header/bottom-bar search buttons dispatch this; SearchPopover listens for it. */
export const OPEN_SEARCH_EVENT = 'qk:open-search'

export type OpenSearchDetail = {
  /** The control that opened the popover; focus returns here on close. */
  origin: HTMLElement | null
  /** True for a real pointer click (animated open); keyboard activation and `/` open instantly. */
  pointer: boolean
  /** Text to prefill the search input with (the hero search field). */
  query?: string
}

export function openSearch(e?: { currentTarget: HTMLElement; detail: number }) {
  const detail: OpenSearchDetail = { origin: e?.currentTarget ?? null, pointer: (e?.detail ?? 0) > 0 }
  window.dispatchEvent(new CustomEvent<OpenSearchDetail>(OPEN_SEARCH_EVENT, { detail }))
}

/** Opens the popover with `query` already typed (hero search field). */
export function openSearchWith(query: string, origin: HTMLElement | null, pointer: boolean) {
  const detail: OpenSearchDetail = { origin, pointer, query }
  window.dispatchEvent(new CustomEvent<OpenSearchDetail>(OPEN_SEARCH_EVENT, { detail }))
}
