const MIN_DISTANCE = 48;

/** What a drag of `dx` by `dy` pixels does: a mostly horizontal swipe left goes forward, right goes back, anything else nothing. */
export function swipeStep(dx: number, dy: number): 1 | -1 | 0 {
  if (Math.abs(dx) < MIN_DISTANCE || Math.abs(dx) < Math.abs(dy) * 1.5) return 0;
  return dx < 0 ? 1 : -1;
}
