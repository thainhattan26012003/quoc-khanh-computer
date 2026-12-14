/** Header/bottom-bar cart buttons and the "Xem giỏ" toast action dispatch this; CartDrawer listens for it. */
export const OPEN_CART_EVENT = 'qk:open-cart'

export function openCart() {
  window.dispatchEvent(new CustomEvent(OPEN_CART_EVENT))
}
