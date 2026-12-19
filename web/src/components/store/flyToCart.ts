/** Cart icons a product image can fly to: the header button, and the bottom bar item on phones. */
const TARGET = '[data-cart-target]'
const LANDED = 'qk-cart-landed'

let inAir = 0

/** Product images flying to the cart icon right now. */
export const flightsInAir = (): number => inAir

/** Calls `cb` every time a flying image reaches the cart icon (or is cut short); returns the unsubscribe. */
export function onCartLanded(cb: () => void): () => void {
  window.addEventListener(LANDED, cb)
  return () => window.removeEventListener(LANDED, cb)
}

/** Rendered and not visibility:hidden. Unlike `offsetParent !== null`, this also holds for position:fixed elements. */
const isShown = (el: HTMLElement) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden'

/**
 * Flies a copy of `from` (a product image) into the first visible cart icon. Purely decorative: call it after the
 * item is already in the cart (the badge waits for the landing to bounce). Does nothing under reduced motion or when
 * no cart icon is on screen.
 */
export function flyToCart(from: HTMLElement): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const target = Array.from(document.querySelectorAll<HTMLElement>(TARGET)).find(isShown)
  if (!target || typeof from.animate !== 'function') return

  const r = from.getBoundingClientRect()
  const t = target.getBoundingClientRect()
  if (r.width === 0 || r.height === 0) return

  const ghost = from.cloneNode(true) as HTMLElement
  ghost.removeAttribute('loading')
  ghost.removeAttribute('id')
  ghost.setAttribute('aria-hidden', 'true')
  Object.assign(ghost.style, {
    position: 'fixed',
    inset: 'auto',
    left: `${r.left}px`,
    top: `${r.top}px`,
    width: `${r.width}px`,
    height: `${r.height}px`,
    margin: '0',
    zIndex: '60',
    pointerEvents: 'none',
    transition: 'none',
  })
  document.body.appendChild(ghost)

  const dx = t.left + t.width / 2 - (r.left + r.width / 2)
  const dy = t.top + t.height / 2 - (r.top + r.height / 2)
  const anim = ghost.animate(
    [
      { transform: 'translate(0, 0) scale(1)', opacity: 1 },
      {
        transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 40}px) scale(0.5)`,
        opacity: 1,
        offset: 0.5,
      },
      { transform: `translate(${dx}px, ${dy}px) scale(0.08)`, opacity: 0.5 },
    ],
    { duration: 420, easing: 'cubic-bezier(.55,0,.45,1)' },
  )
  inAir++
  const done = () => {
    ghost.remove()
    inAir--
    window.dispatchEvent(new Event(LANDED))
  }
  anim.finished.then(done, done)
}
