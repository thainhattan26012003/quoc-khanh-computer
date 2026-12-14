/** Bottom-sheet swipe-down: dismiss on a quick flick (> 0.11 px/ms) or after dragging past 30% of the height. */
export const SWIPE_VELOCITY = 0.11
export const SWIPE_DISTANCE_RATIO = 0.3

export function shouldDismissSwipe({ dy, dt, height }: { dy: number; dt: number; height: number }): boolean {
  if (dy <= 0 || height <= 0) return false
  const velocity = dy / Math.max(dt, 1)
  return velocity > SWIPE_VELOCITY || dy > height * SWIPE_DISTANCE_RATIO
}
